"""딮기 시그널 v3.61.0 라이브 검증 — 메시지북 동선 · SEASON SHELF · 홈 슬림화

  python3 tools/shoot_v361_live.py

- https://dk-signal.vercel.app 에서 /api/config 버전·sw 캐시를 확인하고
  390×844 · 1280×800 화면을 캡처합니다(콘솔 오류 0).
- 라이브 데이터를 건드리지 않습니다 — 투표·1초 응원은 누르지 않습니다.
- 스크린샷: /workspace/downloads/dk-signal/v361-live-*.png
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
  localStorage.setItem('dk.signal.cheerView', 'cheer');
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


async def dismiss(page):
    for _ in range(6):
        if not await page.evaluate(DISMISS):
            break
        await page.wait_for_timeout(300)


async def main():
    with urllib.request.urlopen(LIVE + "api/config", timeout=25) as r:
        cfg = json.loads(r.read().decode())
    check("라이브 api/config 3.61.0", cfg.get("version") == "3.61.0", cfg.get("version"))
    with urllib.request.urlopen(LIVE + "sw.js", timeout=20) as r:
        sw = r.read().decode()
    check("라이브 sw 캐시 v110 + oldEndpoint 복구", "dk-signal-v110" in sw and "oldEndpoint" in sw, None)
    with urllib.request.urlopen(LIVE + "api/cheer?book=1&lite=poll&player=doran&device=livecheck361", timeout=20) as r:
        poll = json.loads(r.read().decode())
    check("라이브 앙케이트 lite 응답", poll.get("ok") and isinstance((poll.get("poll") or {}).get("total"), int),
          json.dumps(poll.get("poll"), ensure_ascii=False)[:120])
    live_total = (poll.get("poll") or {}).get("total") or 0

    console = []
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()

        # ---------- 모바일 ----------
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                        locale="ko-KR", is_mobile=True, has_touch=True)
        await ctx.add_init_script(INIT)
        page = await ctx.new_page()
        page.on("console", lambda m: console.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: console.append(str(e)))
        await page.goto(LIVE, wait_until="networkidle")
        await page.wait_for_timeout(1500)
        await dismiss(page)
        await page.wait_for_timeout(500)
        await page.screenshot(path=str(OUT / "v361-live-home.png"), full_page=True)

        home = await page.evaluate("""() => {
          const vis = (s) => { const e = document.querySelector(s); return !!(e && !e.hidden && e.offsetParent); };
          return {cards: [...document.querySelectorAll('#homeGrid .hc-card')].map(e => e.getAttribute('data-card')).filter(Boolean),
                  guide: vis('#guideBn'),
                  chips: [...document.querySelectorAll('#guideBn .gd-chip')].map(e => e.innerText.replace(/\\n/g,' ')),
                  hiddenLine: (document.querySelector('#hcHiddenLine')||{}).innerText || ''};
        }""")
        check("라이브 홈 = 기본 3카드(공지·캘린더·스코어)", home["cards"] == ["notice", "cal", "score"], home["cards"])
        check("라이브 홈 한 줄 통합 안내", home["guide"], home["chips"])
        check("라이브 홈 '4개 더 켜기'", "더 켜기" in home["hiddenLine"], home["hiddenLine"])

        # 팬 응원 → 응원·질문
        await page.click('[data-tab="cheer"]')
        await page.wait_for_timeout(2000)
        await dismiss(page)
        cheer = await page.evaluate("""() => {
          const q = (s) => document.querySelector(s);
          return {joinSub: (q('#mkJoinSub')||{}).textContent || '',
                  chips: [...document.querySelectorAll('.mk-qrow .mk-q')].map(e => e.innerText.replace(/\\n/g,' ')),
                  pollQ: (q('#fpQ')||{}).textContent || '',
                  opts: [...document.querySelectorAll('#fpOpts .fp-opt')].length,
                  nextHidden: (q('#fpNext')||{}).hidden,
                  total: (q('#fpTotal')||{}).textContent || '',
                  gap: (() => { const rx = q('#fcRx'), sp = q('.fp-sep'); if (!rx||!sp) return null;
                    return Math.round(sp.getBoundingClientRect().top - rx.getBoundingClientRect().bottom); })()};
        }""")
        check("라이브 참여 배너(실제 인원)", "참여" in cheer["joinSub"] and str(live_total) in cheer["joinSub"], (cheer["joinSub"], live_total))
        check("라이브 다섯 코너 칩", len(cheer["chips"]) == 5, cheer["chips"])
        check("라이브 앙케이트 카드(질문·보기 4)", bool(cheer["pollQ"]) and cheer["opts"] == 4, (cheer["pollQ"], cheer["opts"]))
        check("라이브 1초 응원↔앙케이트 구분 여백", cheer["gap"] is not None and cheer["gap"] >= 12, cheer["gap"])
        await page.screenshot(path=str(OUT / "v361-live-cheer-flow.png"))
        await page.evaluate("() => document.querySelector('#fcPoll').scrollIntoView({block:'center'})")
        await page.wait_for_timeout(400)
        await page.screenshot(path=str(OUT / "v361-live-cheer-poll.png"))

        # 전적·기록 → 기록실 → 시즌 책장
        await page.click('[data-tab="solo"]')
        await page.wait_for_timeout(800)
        await page.click('[data-match-view="records"]')
        await page.wait_for_timeout(900)
        await page.click('[data-rc-tab="shelf"]')
        await page.wait_for_timeout(1000)
        shelf = await page.evaluate("""() => {
          const books = [...document.querySelectorAll('.rc-spine')].map(b => {
            const r = b.getBoundingClientRect();
            return {t: b.innerText.replace(/\\n/g,' '), w: Math.round(r.width), h: Math.round(r.height),
                    isNew: b.classList.contains('is-new'), on: b.classList.contains('is-on')};
          });
          const box = document.querySelector('#rcShelfScroll');
          return {books, scrollable: box ? box.scrollWidth > box.clientWidth : null,
                  pages: document.querySelectorAll('.rc-pages .rc-pg').length,
                  ribbon: !!document.querySelector('.rc-ribbon'),
                  pgYear: (document.querySelector('.rc-pg-year')||{}).textContent,
                  next: (document.querySelector('.rc-nextbook')||{}).innerText || '',
                  sill: (() => { const s = document.querySelector('.rc-spine-sill'); if (!s) return null;
                    const r = s.getBoundingClientRect(); return Math.round(r.height); })()};
        }""")
        check("라이브 책장 10권 + 2027 신간", len(shelf["books"]) == 10 and any(b["isNew"] for b in shelf["books"]), len(shelf["books"]))
        check("라이브 책 폭 34px↑ · 높이 44px↑", all(b["w"] >= 34 and b["h"] >= 44 for b in shelf["books"]),
              [(b["w"], b["h"]) for b in shelf["books"]])
        check("라이브 책장 가로 스크롤", shelf["scrollable"] is True, None)
        check("라이브 펼친 책 두 쪽 + 리본 + 선반", shelf["pages"] == 2 and shelf["ribbon"] and shelf["sill"] and shelf["sill"] >= 10,
              (shelf["pages"], shelf["sill"]))
        check("라이브 2019 GRF · NEXT VOLUME", any("GRF" in b["t"] for b in shelf["books"]) and "2027 Dplus Kia" in shelf["next"],
              shelf["next"][:40])
        await page.evaluate("() => document.querySelector('.rc-shelf').scrollIntoView({block:'start'})")
        await page.wait_for_timeout(400)
        await page.screenshot(path=str(OUT / "v361-live-shelf.png"))

        # 얇은 책(2018) 실제 탭
        await page.click('.rc-spine[data-rc-year="2018"]')
        await page.wait_for_timeout(700)
        thin = await page.evaluate("() => ({y: (document.querySelector('.rc-pg-year')||{}).textContent})")
        check("라이브 2018 얇은 책 탭", thin["y"] == "2018", thin)
        await page.evaluate("() => document.querySelector('.rc-shelf').scrollIntoView({block:'start'})")
        await page.wait_for_timeout(300)
        await page.screenshot(path=str(OUT / "v361-live-shelf-2018.png"))
        await ctx.close()

        # ---------- PC ----------
        ctx2 = await browser.new_context(viewport={"width": 1280, "height": 800}, locale="ko-KR")
        await ctx2.add_init_script(INIT)
        p2 = await ctx2.new_page()
        p2.on("console", lambda m: console.append(m.text) if m.type == "error" else None)
        p2.on("pageerror", lambda e: console.append(str(e)))
        await p2.goto(LIVE, wait_until="networkidle")
        await p2.wait_for_timeout(1500)
        await dismiss(p2)
        await p2.screenshot(path=str(OUT / "v361-live-pc-home.png"))
        await p2.click('[data-tab="cheer"]')
        await p2.wait_for_timeout(1800)
        await dismiss(p2)
        await p2.screenshot(path=str(OUT / "v361-live-pc-cheer.png"))
        await p2.click('[data-tab="solo"]')
        await p2.wait_for_timeout(700)
        await p2.click('[data-match-view="records"]')
        await p2.wait_for_timeout(800)
        await p2.click('[data-rc-tab="shelf"]')
        await p2.wait_for_timeout(900)
        await p2.evaluate("() => document.querySelector('.rc-shelf').scrollIntoView({block:'start'})")
        await p2.wait_for_timeout(400)
        await p2.screenshot(path=str(OUT / "v361-live-pc-shelf.png"))
        await ctx2.close()
        await browser.close()

    check("라이브 콘솔 오류 0건", len(console) == 0, console[:5])
    bad = [r for r in results if not r[1]]
    print("\n%d checks, %d failed" % (len(results), len(bad)))
    if bad:
        raise SystemExit(1)


asyncio.run(main())
