"""딮기 시그널 v3.61.1 라이브 검증 — PC 시즌 책장 2열 + 공개 조회 CDN 캐시(B안)

  python3 tools/shoot_v3611_live.py

- https://dk-signal.vercel.app 에서 /api/config 버전·sw 캐시, 공개 6종 Cache-Control·x-vercel-cache(HIT)를 확인합니다.
- 1280×800 PC 책장 두 단(1단 2018~2022 · 2단 2023~신간)과 390×844 한 줄 스크롤을 캡처합니다.
- 라이브 데이터를 건드리지 않습니다 — 투표·응원은 누르지 않습니다.
- 스크린샷: /workspace/downloads/dk-signal/v3611-live-*.png
"""
import asyncio, json, os, pathlib, urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

LIVE = "https://dk-signal.vercel.app/"
OUT = pathlib.Path("/workspace/downloads/dk-signal")
OUT.mkdir(parents=True, exist_ok=True)

INIT = """try {
  localStorage.setItem('dk.signal.lang', 'ko');
  localStorage.setItem('dk.signal.update.seen', '3.58.0');
  var d = new Date();
  var t = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  localStorage.setItem('dk.signal.supPop.hide', t);
  localStorage.removeItem('dk.signal.homeCards');
} catch (e) {}"""

DISMISS = """() => { let h = false;
  const s = document.querySelector('#supPopDone'); if (s && s.offsetParent) { s.click(); h = true; }
  const v = document.querySelector('#votePopClose'); if (v && v.offsetParent) { v.click(); h = true; }
  const u = document.querySelector('#upPopOk') || document.querySelector('#upPopClose'); if (u && u.offsetParent) { u.click(); h = true; }
  return h; }"""

results = []


def check(name, ok, extra=""):
    results.append((name, bool(ok), extra))
    print(("[PASS] " if ok else "[FAIL] ") + name + ((" · " + str(extra)) if extra else ""))


def head(path):
    """응답 헤더만 읽습니다(본문은 닫고 버립니다)."""
    req = urllib.request.Request(LIVE + path, method="GET")
    with urllib.request.urlopen(req, timeout=30) as r:
        return {k.lower(): v for k, v in r.headers.items()}


async def dismiss(page):
    for _ in range(6):
        if not await page.evaluate(DISMISS):
            break
        await page.wait_for_timeout(300)


async def main():
    with urllib.request.urlopen(LIVE + "api/config", timeout=25) as r:
        cfg = json.loads(r.read().decode())
    check("라이브 api/config 3.61.1", cfg.get("version") == "3.61.1", cfg.get("version"))
    with urllib.request.urlopen(LIVE + "api/config?app=1", timeout=25) as r:
        pcfg = json.loads(r.read().decode())
    check("라이브 공개 config(app=1) 에 관리자 값 없음", pcfg.get("admin") is False and not pcfg.get("pushStats"), pcfg.get("admin"))
    with urllib.request.urlopen(LIVE + "sw.js", timeout=20) as r:
        sw = r.read().decode()
    check("라이브 sw 캐시 v111 + ?app=1 config", "dk-signal-v111" in sw and "api/config?app=1" in sw, None)

    # ---------- 공개 조회 CDN 캐시 ----------
    pub = ["api/config?app=1", "api/official?lang=ko", "api/solo", "api/live?lang=ko",
           "api/notices?lang=ko", "api/dk-youtube"]
    for p in pub:
        h1 = head(p)
        h2 = head(p)
        state = h2.get("x-vercel-cache")
        if state == "STALE":           # 만료 뒤 재검증 중(stale-while-revalidate) — 이것도 캐시가 응답한 것
            import time
            time.sleep(3)
            h2 = head(p)
            state = h2.get("x-vercel-cache")
        check("CDN 캐시 " + p + " → 공개 캐시 + 2회째 HIT/STALE(함수 호출 없이 응답)",
              "public" in (h2.get("cache-control") or "") and state in ("HIT", "STALE"),
              (h1.get("cache-control"), h1.get("x-vercel-cache"), state))
    for p in ["api/official?refresh=1", "api/solo?refresh=1"]:
        h = head(p)
        check("CDN 캐시 " + p + " → no-store(캐시 안 함)",
              "no-store" in (h.get("cache-control") or "") and h.get("x-vercel-cache") in ("MISS", "BYPASS"),
              (h.get("cache-control"), h.get("x-vercel-cache")))
    h = head("api/config")
    check("관리자·점검용 /api/config(쿼리 없음) → no-store", "no-store" in (h.get("cache-control") or ""), h.get("cache-control"))

    console = []
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()

        # ---------- PC 1280×800 ----------
        ctx2 = await browser.new_context(viewport={"width": 1280, "height": 800}, device_scale_factor=2, locale="ko-KR")
        await ctx2.add_init_script(INIT)
        p2 = await ctx2.new_page()
        p2.on("console", lambda m: console.append(m.text) if m.type == "error" else None)
        p2.on("pageerror", lambda e: console.append(str(e)))
        await p2.goto(LIVE, wait_until="networkidle")
        await p2.wait_for_timeout(1600)
        await dismiss(p2)
        await p2.click('[data-tab="solo"]')
        await p2.wait_for_timeout(800)
        await p2.click('[data-match-view="records"]')
        await p2.wait_for_timeout(900)
        await p2.click('[data-rc-tab="shelf"]')
        await p2.wait_for_timeout(1200)
        d = await p2.evaluate("""() => {
          const R = (e) => { const r = e.getBoundingClientRect(); return {x: Math.round(r.x), w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.y)}; };
          const q = (s) => document.querySelector(s);
          const shelf = q('.rc-shelf');
          const box = q('#rcShelfScroll');
          const rows = [...document.querySelectorAll('.rc-shelf .rc-row')];
          return {
            card: R(shelf), shelfbox: R(q('.rc-shelf .rc-shelfbox')), year: R(q('.rc-shelf .rc-year')),
            books: [...document.querySelectorAll('.rc-spine')].map(b => ({y: b.getAttribute('data-rc-year') || 'new',
              on: b.classList.contains('is-on'), w: Math.round(b.getBoundingClientRect().width),
              h: Math.round(b.getBoundingClientRect().height)})),
            rows: rows.map(e => [...e.querySelectorAll('.rc-spine')].map(b => b.getAttribute('data-rc-year') || 'new')),
            boards: [...document.querySelectorAll('.rc-shelf .rc-rowboard')].map(e => ({visible: !!e.offsetParent,
              h: Math.round(e.getBoundingClientRect().height), plate: (e.querySelector('.rc-rowplate') || {}).textContent || ''})),
            sill: !!q('.rc-shelf .rc-spine-sill') && !!q('.rc-shelf .rc-spine-sill').offsetParent,
            scrollable: box ? box.scrollWidth > box.clientWidth + 1 : null,
            pageHScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
            tabs: R(q('#rcTabs')),
            pages: document.querySelectorAll('.rc-pages .rc-pg').length,
            pgYear: (q('.rc-pg-year') || {}).textContent,
            next: (q('.rc-nextbook') || {}).innerText || ''
          };
        }""")
        check("라이브 PC 책 10권", len(d["books"]) == 10, len(d["books"]))
        check("라이브 PC 좌우 2열 40:60", abs(d["shelfbox"]["w"] / max(1, d["year"]["w"]) - 40 / 60) < 0.06,
              (d["shelfbox"]["w"], d["year"]["w"]))
        check("라이브 PC 1단 2018~2022 · 2단 2023~신간",
              d["rows"][0] == ["2018", "2019", "2020", "2021", "2022"] and
              d["rows"][1] == ["2023", "2024", "2025", "2026", "new"], d["rows"])
        check("라이브 PC 단별 받침·명패", all(b["visible"] and b["h"] >= 10 for b in d["boards"]) and
              "2018 — 2022" in [b["plate"] for b in d["boards"]] and any("도란" in b["plate"] for b in d["boards"]),
              [b["plate"] for b in d["boards"]])
        check("라이브 PC 한 줄 받침 숨김(두 단 받침으로 대체)", d["sill"] is False, d["sill"])
        check("라이브 PC 책장 가로 스크롤 없음", d["scrollable"] is False, None)
        check("라이브 PC 가로 넘침 0", not d["pageHScroll"], None)
        check("라이브 PC 3탭 620px 가운데", abs(d["tabs"]["w"] - 620 * 1.2) <= 6, d["tabs"])
        check("라이브 PC 펼친 책 두 쪽 + NEXT VOLUME", d["pages"] == 2 and "2027" in d["next"], (d["pages"], d["next"][:30]))
        await p2.evaluate("() => { const s = document.querySelector('.rc-shelf'); window.scrollTo(0, s.getBoundingClientRect().top + window.pageYOffset - 90); }")
        await p2.wait_for_timeout(500)
        await p2.screenshot(path=str(OUT / "v3611-live-pc-shelf.png"))
        await p2.evaluate("() => document.querySelector('.rc-shelf').scrollIntoView({block:'start'})")
        await p2.wait_for_timeout(300)
        await p2.screenshot(path=str(OUT / "v3611-live-pc-shelf-full.png"), full_page=True)
        await ctx2.close()

        # ---------- 모바일 390×844 ----------
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                        locale="ko-KR", is_mobile=True, has_touch=True)
        await ctx.add_init_script(INIT)
        page = await ctx.new_page()
        page.on("console", lambda m: console.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: console.append(str(e)))
        await page.goto(LIVE, wait_until="networkidle")
        await page.wait_for_timeout(1500)
        await dismiss(page)
        await page.click('[data-tab="solo"]')
        await page.wait_for_timeout(700)
        await page.click('[data-match-view="records"]')
        await page.wait_for_timeout(800)
        await page.click('[data-rc-tab="shelf"]')
        await page.wait_for_timeout(1000)
        m = await page.evaluate("""() => {
          const box = document.querySelector('#rcShelfScroll');
          const books = [...document.querySelectorAll('.rc-spine')];
          return {count: books.length, rows: [...document.querySelectorAll('.rc-shelf .rc-row')].map(e => getComputedStyle(e).display),
                  scrollable: box ? box.scrollWidth > box.clientWidth : null,
                  bottoms: books.map(b => Math.round(b.getBoundingClientRect().bottom)),
                  w: books.map(b => Math.round(b.getBoundingClientRect().width)),
                  sill: (() => { const s = document.querySelector('.rc-spine-sill'); return s ? !!s.offsetParent : false; })(),
                  pageHScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1};
        }""")
        check("라이브 모바일 책 10권 · 두 단 풀림(한 줄)", m["count"] == 10 and m["rows"] == ["contents", "contents"] and
              max(m["bottoms"]) - min(m["bottoms"]) <= 8, (m["count"], m["rows"]))
        check("라이브 모바일 가로 스크롤 + 한 줄 받침", m["scrollable"] is True and m["sill"], (m["scrollable"], m["sill"]))
        check("라이브 모바일 책 폭 34px↑ · 가로 넘침 0", all(w >= 34 for w in m["w"]) and not m["pageHScroll"], m["w"])
        await page.evaluate("() => document.querySelector('.rc-shelf').scrollIntoView({block:'start'})")
        await page.wait_for_timeout(400)
        await page.screenshot(path=str(OUT / "v3611-live-m-shelf.png"))
        await ctx.close()

        await browser.close()

    check("라이브 콘솔 오류 0건", len(console) == 0, console[:5])
    bad = [r for r in results if not r[1]]
    print("\n%d checks, %d failed" % (len(results), len(bad)))
    if bad:
        raise SystemExit(1)


asyncio.run(main())
