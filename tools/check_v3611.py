"""딮기 시그널 v3.61.1 로컬 검수 — PC 시즌 책장 2열(좌 40% 2단 · 우 60% 펼친 책)

  tools/with_dev.sh 8797 python3 tools/check_v3611.py 8797

- 모바일 390×844: v3.61.0 과 똑같은 한 줄 가로 스크롤인지(책 10권 · 폭≥34 · 스크롤 · 가운데 정렬 · 한 줄 받침)
- PC 1280×800 / 1024×768 / 1440×900: 좌우 2열(40/60) · 두 단(2018~2022 / 2023~신간) · 단별 받침·명패 ·
  책 넘침 0 · 가로 스크롤 0 · 기록실 3탭 620px 가운데 정렬
- 10개국어 × 390/1280: 콘솔 오류 0 · 가로 넘침 0 · 책장 구조 유지
- 스크린샷: /workspace/scratch/v3611/*.png
"""
import asyncio, json, os, pathlib, sys

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

PORT = sys.argv[1] if len(sys.argv) > 1 else "8797"
BASE = f"http://127.0.0.1:{PORT}/"
OUT = pathlib.Path("/workspace/scratch/v3611")
OUT.mkdir(parents=True, exist_ok=True)

INIT = """try {
  localStorage.setItem('dk.signal.lang', localStorage.getItem('dk.signal.lang') || 'ko');
  localStorage.setItem('dk.signal.update.seen', '3.58.0');
  var d = new Date();
  var t = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  localStorage.setItem('dk.signal.supPop.hide', t);
  localStorage.removeItem('dk.signal.votePop.hide');
  localStorage.removeItem('dk.signal.homeCards');
} catch (e) { localStorage.clear(); }"""

DISMISS = """() => {
  let hit = false;
  const sup = document.querySelector('#supPopDone');
  if (sup && sup.offsetParent) { sup.click(); hit = true; }
  const vp = document.querySelector('#votePopClose');
  if (vp && vp.offsetParent) { vp.click(); hit = true; }
  const up = document.querySelector('#upPopOk') || document.querySelector('#upPopClose');
  if (up && up.offsetParent) { up.click(); hit = true; }
  return hit;
}"""

PROBE = """() => {
  const R = (e) => { const r = e.getBoundingClientRect(); return {x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height)}; };
  const q = (s) => document.querySelector(s);
  const shelf = q('.rc-shelf');
  const box = q('#rcShelfScroll');
  const rows = [...document.querySelectorAll('.rc-shelf .rc-row')];
  const boards = [...document.querySelectorAll('.rc-shelf .rc-rowboard')];
  const books = [...document.querySelectorAll('.rc-spine')];
  const doc = document.documentElement;
  const card = shelf ? R(shelf) : null;
  return {
    shelf: !!shelf,
    card,
    shelf2: q('.rc-shelf2') ? R(q('.rc-shelf2')) : null,
    shelfbox: q('.rc-shelf .rc-shelfbox') ? R(q('.rc-shelf .rc-shelfbox')) : null,
    year: q('.rc-shelf .rc-year') ? R(q('.rc-shelf .rc-year')) : null,
    rowDisplay: rows.map(e => getComputedStyle(e).display),
    rowbooksDisplay: [...document.querySelectorAll('.rc-shelf .rc-rowbooks')].map(e => getComputedStyle(e).display),
    rows: rows.map(e => ({row: e.getAttribute('data-row'), box: R(e),
      books: [...e.querySelectorAll('.rc-spine')].map(b => {
        const r = b.getBoundingClientRect();
        return {y: b.getAttribute('data-rc-year') || 'new', left: Math.round(r.x), top: Math.round(r.y),
                w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom)};
      })})),
    boards: boards.map(e => ({visible: !!(e.offsetParent) && getComputedStyle(e).display !== 'none', box: R(e), h: R(e).h,
      plate: (e.querySelector('.rc-rowplate') || {}).textContent || ''})),
    sill: q('.rc-shelf .rc-spine-sill') ? {visible: !!q('.rc-shelf .rc-spine-sill').offsetParent, box: R(q('.rc-shelf .rc-spine-sill')), h: R(q('.rc-shelf .rc-spine-sill')).h} : null,
    books: books.map(b => {
      const r = b.getBoundingClientRect();
      return {y: b.getAttribute('data-rc-year') || 'new', on: b.classList.contains('is-on'),
              isNew: b.classList.contains('is-new'), left: Math.round(r.x), top: Math.round(r.y), bottom: Math.round(r.bottom),
              w: Math.round(r.width), h: Math.round(r.height)};
    }),
    scrollable: box ? box.scrollWidth > box.clientWidth + 1 : null,
    scrollW: box ? box.scrollWidth : null,
    clientW: box ? box.clientWidth : null,
    selectedCentered: (() => {
      if (!box) return null;
      const on = box.querySelector('.rc-spine.is-on');
      if (!on) return null;
      const br = box.getBoundingClientRect(), or = on.getBoundingClientRect();
      return Math.round((or.left + or.width / 2) - (br.left + br.width / 2));
    })(),
    docScrollW: doc.scrollWidth, docClientW: doc.clientWidth,
    pageHScroll: doc.scrollWidth > doc.clientWidth + 1,
    tabs: q('#rcTabs') ? R(q('#rcTabs')) : null,
    pages: document.querySelectorAll('.rc-pages .rc-pg').length,
    ribbon: !!q('.rc-ribbon'),
    pgYear: (q('.rc-pg-year') || {}).textContent,
    nextVol: (q('.rc-nextbook') || {}).innerText || '',
    hint: (q('.rc-shelf-hint') || {}).textContent || '',
    chMeta: (q('.rc-shelf .rc-ch span') || {}).textContent || '',
    lang: (q('html') || {}).getAttribute('lang')
  };
}"""


async def dismiss(page):
    for _ in range(6):
        if not await page.evaluate(DISMISS):
            break
        await page.wait_for_timeout(300)


async def to_shelf(page):
    await page.click('[data-tab="solo"]')
    await page.wait_for_timeout(600)
    await page.click('[data-match-view="records"]')
    await page.wait_for_timeout(600)
    await page.click('[data-rc-tab="shelf"]')
    await page.wait_for_timeout(800)


def overlaps(a, b):
    """픽셀 사각형 겹침 여부(여유 1px)"""
    return not (a["x"] + a["w"] <= b["x"] + 1 or b["x"] + b["w"] <= a["x"] + 1 or
                a["y"] + a["h"] <= b["y"] + 1 or b["y"] + b["h"] <= a["y"] + 1)


async def main():
    report = {"console": [], "checks": []}

    def check(name, ok, extra=""):
        report["checks"].append({"name": name, "ok": bool(ok), "extra": extra})
        print(("[PASS] " if ok else "[FAIL] ") + name + ((" · " + str(extra)) if extra else ""))

    async with async_playwright() as pw:
        browser = await pw.chromium.launch()

        # ================= 모바일 390×844 : v3.61.0 그대로 =================
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                        locale="ko-KR", is_mobile=True, has_touch=True)
        await ctx.add_init_script(INIT)
        page = await ctx.new_page()
        page.on("console", lambda m: report["console"].append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: report["console"].append(str(e)))
        await page.goto(BASE, wait_until="networkidle")
        await page.wait_for_timeout(1200)
        await dismiss(page)
        await to_shelf(page)
        m = await page.evaluate(PROBE)
        report["mobile"] = m
        check("모바일 책 10권", len(m["books"]) == 10, len(m["books"]))
        check("모바일 두 단 묶음은 display:contents(한 줄 유지)", m["rowDisplay"] == ["contents", "contents"], m["rowDisplay"])
        check("모바일 단별 받침 숨김", all(not b["visible"] for b in m["boards"]), [b["visible"] for b in m["boards"]])
        check("모바일 한 줄 받침 보임", m["sill"] and m["sill"]["visible"], m["sill"])
        check("모바일 가로 스크롤 동작", m["scrollable"] is True, (m["scrollW"], m["clientW"]))
        check("모바일 책 폭 ≥34px", all(b["w"] >= 34 for b in m["books"]), [b["w"] for b in m["books"]])
        check("모바일 책 높이 ≥44px", all(b["h"] >= 44 for b in m["books"]), [b["h"] for b in m["books"]])
        at_max = await page.evaluate("() => { const b = document.querySelector('#rcShelfScroll'); return b.scrollLeft >= (b.scrollWidth - b.clientWidth) - 2; }")
        check("모바일 고른 책 가운데 정렬(끝 책은 최대 스크롤)", m["selectedCentered"] is not None and
              (abs(m["selectedCentered"]) <= 24 or at_max), (m["selectedCentered"], at_max))
        check("모바일 펼친 책 두 쪽 + 리본", m["pages"] == 2 and m["ribbon"], m["pages"])
        check("모바일 가로 넘침 0", not m["pageHScroll"], (m["docScrollW"], m["docClientW"]))
        # 책들이 정말 한 줄인지: 모든 책의 bottom 이 같고 x 가 증가
        bots = [b["bottom"] for b in m["books"]]
        check("모바일 책 10권이 한 줄", max(bots) - min(bots) <= 8, bots)
        await page.screenshot(path=str(OUT / "m-shelf.png"), full_page=True)
        await page.evaluate("() => document.querySelector('.rc-shelf').scrollIntoView({block:'start'})")
        await page.wait_for_timeout(300)
        await page.screenshot(path=str(OUT / "m-shelf-card.png"))
        # 2018 얇은 책 탭 → 상세 2018
        await page.evaluate("() => { const b = document.querySelector('.rc-spine[data-rc-year=\"2018\"]'); b.scrollIntoView({inline:'center', block:'nearest'}); }")
        await page.wait_for_timeout(300)
        bb = await page.evaluate("""() => { const r = document.querySelector('.rc-spine[data-rc-year="2018"]').getBoundingClientRect();
             return {cx: r.left + r.width/2, cy: r.top + r.height/2}; }""")
        await page.mouse.click(bb["cx"], bb["cy"])
        await page.wait_for_timeout(700)
        thin = await page.evaluate("() => ({year: (document.querySelector('.rc-pg-year')||{}).textContent, next: !!document.querySelector('.rc-nextbook')})")
        check("모바일 2018 책 탭 → 상세 2018", thin["year"] == "2018", thin)
        # 쇼메이커(6+4권) — 단 나누기가 비뚤어지지 않는지
        await page.evaluate("""() => { const b = document.querySelector('.rc-p[data-rc-p="showmaker"]'); if (b) b.click(); }""")
        await page.wait_for_timeout(800)
        smM = await page.evaluate(PROBE)
        report["mobile_showmaker"] = smM
        check("모바일 쇼메이커 책 11권(2017~2026+신간)", len(smM["books"]) == 11, len(smM["books"]))
        check("모바일 쇼메이커도 한 줄", max(b["bottom"] for b in smM["books"]) - min(b["bottom"] for b in smM["books"]) <= 8,
              [b["bottom"] for b in smM["books"]])
        await ctx.close()

        # ================= PC =================
        for (w, h, tag) in [(1280, 800, "1280"), (1024, 768, "1024"), (1440, 900, "1440")]:
            ctx2 = await browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, locale="ko-KR")
            await ctx2.add_init_script(INIT)
            p2 = await ctx2.new_page()
            p2.on("console", lambda mm: report["console"].append(mm.text) if mm.type == "error" else None)
            p2.on("pageerror", lambda e: report["console"].append(str(e)))
            await p2.goto(BASE, wait_until="networkidle")
            await p2.wait_for_timeout(1100)
            await dismiss(p2)
            await to_shelf(p2)
            await p2.evaluate("() => document.querySelector('.rc-shelf').scrollIntoView({block:'start'})")
            await p2.wait_for_timeout(300)
            await p2.screenshot(path=str(OUT / f"pc{tag}-shelf-view.png"))
            await p2.screenshot(path=str(OUT / f"pc{tag}-shelf.png"), full_page=True)
            d = await p2.evaluate(PROBE)
            report[f"pc{tag}"] = d
            print(f"--- PC {w}x{h} ---")
            check(f"[{tag}] 책 10권", len(d["books"]) == 10, len(d["books"]))
            check(f"[{tag}] 좌우 2열(40:60)", d["shelfbox"] and d["year"] and
                  abs((d["shelfbox"]["w"] / max(1, d["year"]["w"])) - 40 / 60) < 0.06,
                  (d["shelfbox"]["w"], d["year"]["w"]))
            check(f"[{tag}] 두 단 모두 보임", all(b["visible"] for b in d["boards"]), [b["visible"] for b in d["boards"]])
            rowA = [r for r in d["rows"] if r["row"] == "1"]
            rowB = [r for r in d["rows"] if r["row"] == "2"]
            check(f"[{tag}] 1단 2018~2022 (5권)", rowA and [b["y"] for b in rowA[0]["books"]] == ["2018", "2019", "2020", "2021", "2022"],
                  rowA and [b["y"] for b in rowA[0]["books"]])
            check(f"[{tag}] 2단 2023~2026 + 2027 신간(5권)", rowB and [b["y"] for b in rowB[0]["books"]] == ["2023", "2024", "2025", "2026", "new"],
                  rowB and [b["y"] for b in rowB[0]["books"]])
            check(f"[{tag}] 단별 명패(2018 — 2022 / 도란 · 최현준)",
                  any("2018 — 2022" == b["plate"] for b in d["boards"]) and any("도란" in b["plate"] for b in d["boards"]),
                  [b["plate"] for b in d["boards"]])
            check(f"[{tag}] 단별 받침줄 온전히 보임", all(b["h"] >= 10 for b in d["boards"]), [b["h"] for b in d["boards"]])
            check(f"[{tag}] 책장 가로 스크롤 없음", d["scrollable"] is False, (d["scrollW"], d["clientW"]))
            check(f"[{tag}] 페이지 가로 넘침 0", not d["pageHScroll"], (d["docScrollW"], d["docClientW"]))
            check(f"[{tag}] 책이 카드 밖으로 넘치지 않음",
                  all(d["card"]["x"] <= b["left"] and b["left"] + b["w"] <= d["card"]["x"] + d["card"]["w"] for b in d["books"]),
                  [(b["left"], b["w"]) for b in d["books"]])
            check(f"[{tag}] 1·2단이 서로 겹치지 않음", not overlaps(rowA[0]["box"], rowB[0]["box"]), (rowA[0]["box"]["y"], rowB[0]["box"]["y"]))
            check(f"[{tag}] 책장과 펼친 책이 겹치지 않음", not overlaps(d["shelfbox"], d["year"]), (d["shelfbox"], d["year"]))
            check(f"[{tag}] 기록실 3탭 가운데 정렬 · 폭 620px(zoom 반영)", d["tabs"] and
                  abs(d["tabs"]["w"] - 620 * 1.2) <= 6 and abs((d["tabs"]["x"] + d["tabs"]["w"] / 2) - d["docClientW"] / 2) <= 6,
                  d["tabs"])
            check(f"[{tag}] 펼친 책 두 쪽 + 리본", d["pages"] == 2 and d["ribbon"], d["pages"])
            check(f"[{tag}] NEXT VOLUME 2027", "2027" in d["nextVol"], d["nextVol"][:40])
            # 고른 책(2026)이 책장 안에 있고 2단에 있음
            on = [b for b in d["books"] if b["on"]]
            check(f"[{tag}] 고른 책(2026) 표시", len(on) == 1 and on[0]["y"] == "2026", on and on[0]["y"])
            # 책 폭이 두께 비례(2025 > 2018)
            w2018 = [b["w"] for b in d["books"] if b["y"] == "2018"][0]
            w2025 = [b["w"] for b in d["books"] if b["y"] == "2025"][0]
            check(f"[{tag}] PC 책 폭 1.2배(두께 비례 유지)", w2025 > w2018 and w2018 >= 40, (w2018, w2025))
            # 책 누르기 → 오른쪽 책이 그 해로
            await p2.evaluate("() => { const b = document.querySelector('.rc-spine[data-rc-year=\"2021\"]'); b.click(); }")
            await p2.wait_for_timeout(600)
            y21 = await p2.evaluate("() => ({year: (document.querySelector('.rc-pg-year')||{}).textContent, on: (document.querySelector('.rc-spine.is-on')||{}).getAttribute('data-rc-year')})")
            check(f"[{tag}] 책 탭 → 오른쪽 펼친 책 그 해로", y21["year"] == "2021" and y21["on"] == "2021", y21)
            await p2.screenshot(path=str(OUT / f"pc{tag}-shelf-2021.png"))
            await ctx2.close()

        # 쇼메이커(1단 6권) — 두 단에서 넘치지 않는지
        ctx3 = await browser.new_context(viewport={"width": 1280, "height": 800}, device_scale_factor=1, locale="ko-KR")
        await ctx3.add_init_script(INIT)
        p3 = await ctx3.new_page()
        p3.on("console", lambda mm: report["console"].append(mm.text) if mm.type == "error" else None)
        p3.on("pageerror", lambda e: report["console"].append(str(e)))
        await p3.goto(BASE, wait_until="networkidle")
        await p3.wait_for_timeout(1100)
        await dismiss(p3)
        await to_shelf(p3)
        await p3.evaluate("""() => { const b = document.querySelector('.rc-p[data-rc-p="showmaker"]'); if (b) b.click(); }""")
        await p3.wait_for_timeout(900)
        sm = await p3.evaluate(PROBE)
        report["pc_showmaker"] = sm
        ra = [r for r in sm["rows"] if r["row"] == "1"]
        rb = [r for r in sm["rows"] if r["row"] == "2"]
        check("PC 쇼메이커 1단 6권(2017~2022) · 2단 5권", ra and len(ra[0]["books"]) == 6 and rb and len(rb[0]["books"]) == 5,
              (ra and len(ra[0]["books"]), rb and len(rb[0]["books"])))
        check("PC 쇼메이커 1단이 책장 칸 안에 들어감",
              all(sm["shelfbox"]["x"] <= b["left"] and b["left"] + b["w"] <= sm["shelfbox"]["x"] + sm["shelfbox"]["w"] + 1 for b in ra[0]["books"]),
              [(b["left"], b["w"]) for b in ra[0]["books"]])
        check("PC 쇼메이커 책 폭 ≥34px", all(b["w"] >= 34 for b in sm["books"]), [b["w"] for b in sm["books"]])
        check("PC 쇼메이커 가로 스크롤 없음", sm["scrollable"] is False, (sm["scrollW"], sm["clientW"]))
        await p3.screenshot(path=str(OUT / "pc1280-shelf-showmaker.png"), full_page=True)
        # 딜라이트(1단 2권) — 1단이 비어 보이지 않는지
        await p3.evaluate("""() => { const b = document.querySelector('.rc-p[data-rc-p="delight"]'); if (b) b.click(); }""")
        await p3.wait_for_timeout(800)
        dl = await p3.evaluate(PROBE)
        check("PC 딜라이트 1단 2권 · 2단 5권", [len(r["books"]) for r in dl["rows"]] == [2, 5], [len(r["books"]) for r in dl["rows"]])
        await p3.screenshot(path=str(OUT / "pc1280-shelf-delight.png"), full_page=True)
        await ctx3.close()

        # ================= 10개국어 =================
        langs = ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]
        lang_rows = []
        for lg in langs:
            for (vw, vh) in [(1280, 800), (390, 844)]:
                ctxl = await browser.new_context(viewport={"width": vw, "height": vh}, device_scale_factor=1, locale="ko-KR")
                await ctxl.add_init_script(INIT.replace("'ko'", repr(lg)))
                pl = await ctxl.new_page()
                before = len(report["console"])
                pl.on("console", lambda mm: report["console"].append(mm.text) if mm.type == "error" else None)
                pl.on("pageerror", lambda e: report["console"].append(str(e)))
                await pl.goto(BASE, wait_until="networkidle")
                await pl.wait_for_timeout(900)
                await dismiss(pl)
                await to_shelf(pl)
                d = await pl.evaluate(PROBE)
                lang_rows.append({"lang": lg, "w": vw, "books": len(d["books"]), "hscroll": d["pageHScroll"],
                                  "rows": d["rowDisplay"], "hint": d["hint"][:40], "meta": d["chMeta"][:50],
                                  "err": len(report["console"]) - before, "cols": d["shelfbox"] and d["year"] and
                                  abs((d["shelfbox"]["w"] / max(1, d["year"]["w"])) - 40 / 60) < 0.06})
                if vw == 1280:
                    await pl.screenshot(path=str(OUT / f"lang-{lg}-1280.png"))
                else:
                    await pl.screenshot(path=str(OUT / f"lang-{lg}-390.png"))
                await ctxl.close()
        report["langs"] = lang_rows
        check("10개국어 × 390/1280 모두 책 10권", all(r["books"] == 10 for r in lang_rows), [r for r in lang_rows if r["books"] != 10])
        check("10개국어 가로 넘침 0", all(not r["hscroll"] for r in lang_rows), [r for r in lang_rows if r["hscroll"]])
        check("10개국어 PC 좌우 2열 유지", all(r["cols"] for r in lang_rows if r["w"] == 1280), [r for r in lang_rows if r["w"] == 1280 and not r["cols"]])
        check("10개국어 모바일 한 줄 유지", all(r["rows"] == ["contents", "contents"] for r in lang_rows if r["w"] == 390), None)
        check("10개국어 콘솔 오류 0", all(r["err"] == 0 for r in lang_rows), [r for r in lang_rows if r["err"]])

        await browser.close()

    check("콘솔 오류 0건(전체)", len(report["console"]) == 0, report["console"][:5])
    (OUT / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2))
    bad = [c for c in report["checks"] if not c["ok"]]
    print("\n%d checks, %d failed" % (len(report["checks"]), len(bad)))
    if bad:
        print("failed: " + " | ".join(c["name"] for c in bad))
        sys.exit(1)


asyncio.run(main())
