"""딮기 시그널 v3.61.0 로컬 검수 — 책장 · 메시지북 동선 · 홈 슬림화

  tools/with_dev.sh 8795 python3 tools/shoot_v361_local.py 8795

- 390×844 / 1280×800 에서 실제 렌더링을 캡처하고 콘솔 오류를 셉니다.
- 스크린샷: /workspace/scratch/mockup-v361/*.png
"""
import asyncio, json, os, pathlib, sys

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.libs/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

PORT = sys.argv[1] if len(sys.argv) > 1 else "8795"
BASE = f"http://127.0.0.1:{PORT}/"
OUT = pathlib.Path("/workspace/scratch/mockup-v361")
OUT.mkdir(parents=True, exist_ok=True)

INIT = """try {
  localStorage.setItem('dk.signal.lang', 'ko');
  localStorage.setItem('dk.signal.update.seen', '3.58.0');
  localStorage.setItem('dk.signal.up.seen', '3.61.0');
  var d = new Date();
  var t = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  localStorage.setItem('dk.signal.supPop.hide', t);
  localStorage.removeItem('dk.signal.votePop.hide');
  localStorage.removeItem('dk.signal.homeCards');
  localStorage.setItem('dk.signal.cheerView', 'cheer');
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


async def dismiss(page):
    for _ in range(6):
        if not await page.evaluate(DISMISS):
            break
        await page.wait_for_timeout(300)


async def main():
    report = {"console": [], "checks": []}

    def check(name, ok, extra=""):
        report["checks"].append({"name": name, "ok": bool(ok), "extra": extra})
        print(("[PASS] " if ok else "[FAIL] ") + name + ((" · " + str(extra)) if extra else ""))

    async with async_playwright() as pw:
        browser = await pw.chromium.launch()

        # ---------- 모바일 390×844 ----------
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                        locale="ko-KR", is_mobile=True, has_touch=True)
        await ctx.add_init_script(INIT)
        page = await ctx.new_page()
        page.on("console", lambda m: report["console"].append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: report["console"].append(str(e)))
        await page.goto(BASE, wait_until="networkidle")
        await page.wait_for_timeout(1200)
        await dismiss(page)
        await page.wait_for_timeout(400)

        # 홈
        await page.screenshot(path=str(OUT / "m-home.png"), full_page=True)
        home = await page.evaluate("""() => {
          const vis = (sel) => { const e = document.querySelector(sel); return !!(e && !e.hidden && e.offsetParent); };
          const cards = [...document.querySelectorAll('#homeGrid .hc-card')].map(e => e.getAttribute('data-card')).filter(Boolean);
          return {
            cards, guide: vis('#guideBn'),
            guideChips: [...document.querySelectorAll('#guideBn .gd-chip')].map(e => e.textContent.trim()),
            dday: vis('#ddayBn'), game: vis('#gameBn'), survey: vis('#surveyBn'),
            hiddenLine: (document.querySelector('#hcHiddenLine') || {}).textContent || ''
          };
        }""")
        report["home"] = home
        check("홈 기본 카드 = 공지·캘린더·스코어", home["cards"] == ["notice", "cal", "score"], home["cards"])
        check("홈 한 줄 통합 안내 노출", home["guide"] and len(home["guideChips"]) >= 2, home["guideChips"])
        check("예전 배너 3종 숨김", not home["dday"] and not home["game"] and not home["survey"], None)
        check("'n개 더 켜기' 줄", "더 켜기" in home["hiddenLine"], home["hiddenLine"])

        # 홈 편집 시트
        await page.click("#homeCustomBtn")
        await page.wait_for_timeout(500)
        await page.screenshot(path=str(OUT / "m-home-edit.png"))
        presets = await page.evaluate("() => [...document.querySelectorAll('[data-preset]')].map(e => e.textContent.trim())")
        report["presets"] = presets
        check("프리셋 4종(기본 5개 포함)", len(presets) == 4, presets)
        await page.keyboard.press("Escape")
        await page.wait_for_timeout(300)
        await dismiss(page)

        # 팬 응원 → 응원·질문
        await page.click('[data-tab="cheer"]')
        await page.wait_for_timeout(1400)
        await dismiss(page)
        cheer = await page.evaluate("""() => {
          const q = (s) => document.querySelector(s);
          const poll = q('#fcPoll');
          return {
            join: (q('#mkJoin')||{}).innerText || '',
            joinSub: (q('#mkJoinSub')||{}).textContent || '',
            chips: [...document.querySelectorAll('#mkQ .mk-q, .mk-qrow .mk-q')].map(e => e.innerText.replace(/\\n/g,' ')),
            pollQ: (q('#fpQ')||{}).textContent || '',
            opts: [...document.querySelectorAll('#fpOpts .fp-opt')].map(e => e.innerText.replace(/\\n/g,' ')),
            sepText: (q('.fp-sep')||{}).innerText || '',
            nextHidden: (q('#fpNext')||{}).hidden,
            moreHidden: (q('#fpMore')||{}).hidden,
            total: (q('#fpTotal')||{}).textContent || '',
            pollGap: (() => { const rx = q('#fcRx'), sp = q('.fp-sep'); if (!rx || !sp) return null;
              return Math.round(sp.getBoundingClientRect().top - rx.getBoundingClientRect().bottom); })()
          };
        }""")
        report["cheer"] = cheer
        check("메시지북 참여 배너 + 실제 인원 문구", "VOL.1" in cheer["join"] and cheer["joinSub"].strip() != "", cheer["joinSub"])
        check("5코너 칩 5개(05 준비 중)", len(cheer["chips"]) == 5, cheer["chips"])
        check("앙케이트 카드 질문·보기 4개", bool(cheer["pollQ"]) and len(cheer["opts"]) == 4, cheer["pollQ"])
        check("1초 응원과 구분선 여백 ≥ 12px", cheer["pollGap"] is not None and cheer["pollGap"] >= 12, cheer["pollGap"])
        check("미투표 → '메시지북에서 보기' 보이고 CTA 숨김", cheer["nextHidden"] and not cheer["moreHidden"], None)
        await page.screenshot(path=str(OUT / "m-cheer-top.png"))
        await page.evaluate("() => document.querySelector('#fcPoll').scrollIntoView({block:'center'})")
        await page.wait_for_timeout(400)
        await page.screenshot(path=str(OUT / "m-cheer-poll.png"))

        # 투표 → CTA
        if cheer["opts"]:
            await page.click("#fpOpts .fp-opt:nth-child(2)")
            await page.wait_for_timeout(1600)
        after = await page.evaluate("""() => {
          const q = (s) => document.querySelector(s);
          const on = q('#fpOpts .fp-opt.is-on');
          return {on: on ? on.innerText.replace(/\\n/g,' ') : '', nextHidden: (q('#fpNext')||{}).hidden,
                  nextText: (q('#fpNext')||{}).innerText || '', done: (q('#fpDone')||{}).textContent || '',
                  total: (q('#fpTotal')||{}).textContent || ''};
        }""")
        report["vote"] = after
        check("투표 반영(내 선택)", bool(after["on"]), after["on"])
        check("투표 후 다음 코너 CTA 노출", (not after["nextHidden"]) and "03" in after["nextText"] or "첫인상" in after["nextText"], after["nextText"])
        await page.screenshot(path=str(OUT / "m-cheer-voted.png"))
        # CTA → 메시지북 03
        await page.click("#fpNext")
        await page.wait_for_timeout(1200)
        book = await page.evaluate("""() => {
          const vis = (s) => { const e = document.querySelector(s); return !!(e && !e.hidden); };
          return {bookPane: vis('#fcPaneBook'), first: vis('#bkFirstSec'), open: (document.querySelector('[data-bk-go].is-sel')||{}).textContent || ''};
        }""")
        report["book"] = book
        check("CTA → 메시지북 03 첫인상 코너 열림", book["bookPane"] and book["first"], book["open"])
        await page.screenshot(path=str(OUT / "m-book-first.png"))

        # 전적·기록 → 기록실 → 시즌 책장
        await page.click('[data-tab="solo"]')
        await page.wait_for_timeout(700)
        await page.click('[data-match-view="records"]')
        await page.wait_for_timeout(900)
        await page.click('[data-rc-tab="shelf"]')
        await page.wait_for_timeout(900)
        shelf = await page.evaluate("""() => {
          const box = document.querySelector('#rcShelfScroll');
          const books = [...document.querySelectorAll('.rc-spine')].map(b => {
            const r = b.getBoundingClientRect();
            return {t: b.innerText.replace(/\\n/g,' '), w: Math.round(r.width), h: Math.round(r.height),
                    on: b.classList.contains('is-on'), isNew: b.classList.contains('is-new'),
                    aria: b.getAttribute('aria-label')};
          });
          const sill = document.querySelector('.rc-spine-sill');
          let sillVisible = null;
          if (sill) { const r = sill.getBoundingClientRect(); sillVisible = r.height >= 10 && r.bottom <= window.innerHeight + window.scrollY + 400; }
          return {count: books.length, books, scrollable: box ? box.scrollWidth > box.clientWidth : null,
                  scrollLeft: box ? box.scrollLeft : null, clientW: box ? box.clientWidth : null,
                  selectedCentered: (() => {
                    const on = box && box.querySelector('.rc-spine.is-on');
                    if (!on) return null;
                    const br = box.getBoundingClientRect(), or = on.getBoundingClientRect();
                    return Math.round((or.left + or.width / 2) - (br.left + br.width / 2));
                  })(),
                  atMax: (() => { if (!box) return null; return box.scrollLeft >= (box.scrollWidth - box.clientWidth) - 2; })(),
                  sillVisible,
                  ribbon: !!document.querySelector('.rc-ribbon'),
                  pages: document.querySelectorAll('.rc-pages .rc-pg').length,
                  pgYear: (document.querySelector('.rc-pg-year')||{}).textContent,
                  nextVol: (document.querySelector('.rc-nextbook')||{}).innerText || ''};
        }""")
        report["shelf"] = shelf
        check("책 10권(2018~2026 + 2027 신간)", shelf["count"] == 10, shelf["count"])
        check("모든 책 폭 ≥ 34px", all(b["w"] >= 34 for b in shelf["books"]), [b["w"] for b in shelf["books"]])
        check("모든 책 높이 ≥ 44px(히트 영역)", all(b["h"] >= 44 for b in shelf["books"]), [b["h"] for b in shelf["books"]])
        check("가로 스크롤 동작", shelf["scrollable"] is True, shelf["scrollLeft"])
        check("고른 책 가운데 정렬(끝 책은 최대 스크롤까지)", shelf["selectedCentered"] is not None and
              (abs(shelf["selectedCentered"]) <= 24 or shelf["atMax"]), (shelf["selectedCentered"], shelf["atMax"]))
        check("선반 받침 온전히 보임", shelf["sillVisible"] is True, shelf["sillVisible"])
        check("펼친 책 두 쪽 + 책갈피 리본", shelf["pages"] == 2 and shelf["ribbon"], shelf["pages"])
        check("2027 신간 책 + NEXT VOLUME", any(b["isNew"] for b in shelf["books"]) and "2027" in shelf["nextVol"], shelf["nextVol"][:60])
        check("2019 약어 GRF", any("GRF" in b["t"] for b in shelf["books"]), [b["t"] for b in shelf["books"]][:4])
        await page.screenshot(path=str(OUT / "m-shelf.png"), full_page=True)
        await page.evaluate("() => document.querySelector('.rc-shelf').scrollIntoView({block:'start'})")
        await page.wait_for_timeout(400)
        await page.screenshot(path=str(OUT / "m-shelf-card.png"))

        # 얇은 책(2018) 누르기 — 히트 영역 확인
        await page.evaluate("() => { const b = document.querySelector('.rc-spine[data-rc-year=\"2018\"]'); b.scrollIntoView({inline:'center', block:'nearest'}); }")
        await page.wait_for_timeout(300)
        box = await page.evaluate("""() => { const b = document.querySelector('.rc-spine[data-rc-year="2018"]');
          const r = b.getBoundingClientRect(); return {x: r.left + r.width/2, y: r.top + r.height/2, w: r.width}; }""")
        await page.mouse.click(box["x"], box["y"])
        await page.wait_for_timeout(700)
        thin = await page.evaluate("""() => ({year: (document.querySelector('.rc-pg-year')||{}).textContent,
             vol: (document.querySelector('.rc-pg-k')||{}).textContent,
             team: (document.querySelector('.rc-pg-team')||{}).innerText,
             next: !!document.querySelector('.rc-nextbook'),
             pageno: (document.querySelector('.rc-pageno')||{}).textContent})""")
        report["thin"] = thin
        check("2018 얇은 책 탭 → 상세 2018", thin["year"] == "2018", thin)
        await page.screenshot(path=str(OUT / "m-shelf-2018.png"))

        # 2027 신간 책 탭
        await page.click(".rc-spine.is-new")
        await page.wait_for_timeout(600)
        await page.wait_for_timeout(900)
        flash = await page.evaluate("() => !!document.querySelector('.rc-nextbook.is-flash')")
        check("2027 신간 탭 → NEXT VOLUME 카드 강조", flash, None)
        await page.screenshot(path=str(OUT / "m-shelf-2027.png"))

        # 다른 선수(쇼메이커) 책장 — 데이터 다른 선수도 같은 구조
        await page.evaluate("""() => { const b = document.querySelector('.rc-p[data-rc-p="showmaker"]'); if (b) b.click(); }""")
        await page.wait_for_timeout(900)
        sm = await page.evaluate("""() => ({books: document.querySelectorAll('.rc-spine').length,
             tm: document.querySelectorAll('.rc-spine .tm').length,
             label: [...document.querySelectorAll('.rc-spine .tm')].map(e => e.textContent)})""")
        report["showmaker"] = sm
        check("쇼메이커 책장(자기 커리어 연도 + 신간) + 약어", sm["books"] == sm["tm"] and sm["books"] >= 10 and "DWG" in sm["label"], sm)
        await page.screenshot(path=str(OUT / "m-shelf-showmaker.png"))

        await ctx.close()

        # ---------- PC 1280×800 ----------
        ctx2 = await browser.new_context(viewport={"width": 1280, "height": 800}, device_scale_factor=1, locale="ko-KR")
        await ctx2.add_init_script(INIT)
        p2 = await ctx2.new_page()
        p2.on("console", lambda m: report["console"].append(m.text) if m.type == "error" else None)
        p2.on("pageerror", lambda e: report["console"].append(str(e)))
        await p2.goto(BASE, wait_until="networkidle")
        await p2.wait_for_timeout(1200)
        await dismiss(p2)
        await p2.screenshot(path=str(OUT / "pc-home.png"))
        await p2.click('[data-tab="cheer"]')
        await p2.wait_for_timeout(1400)
        await dismiss(p2)
        await p2.screenshot(path=str(OUT / "pc-cheer.png"), full_page=True)
        await p2.click('[data-tab="solo"]')
        await p2.wait_for_timeout(700)
        await p2.click('[data-match-view="records"]')
        await p2.wait_for_timeout(800)
        await p2.click('[data-rc-tab="shelf"]')
        await p2.wait_for_timeout(900)
        await p2.evaluate("() => document.querySelector('.rc-shelf').scrollIntoView({block:'start'})")
        await p2.wait_for_timeout(300)
        await p2.screenshot(path=str(OUT / "pc-shelf.png"), full_page=True)
        pcShelf = await p2.evaluate("""() => {
          const books = [...document.querySelectorAll('.rc-spine')];
          return {count: books.length, w: books.map(b => Math.round(b.getBoundingClientRect().width)),
                  scrollable: (() => { const box = document.querySelector('#rcShelfScroll'); return box ? box.scrollWidth > box.clientWidth : null; })()};
        }""")
        report["pcShelf"] = pcShelf
        check("PC 책장 10권 · 폭 유지", pcShelf["count"] == 10, pcShelf["w"])
        await ctx2.close()
        await browser.close()

    check("콘솔 오류 0건", len(report["console"]) == 0, report["console"][:5])
    (OUT / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2))
    bad = [c for c in report["checks"] if not c["ok"]]
    print("\n%d checks, %d failed" % (len(report["checks"]), len(bad)))
    if bad:
        print("failed: " + " | ".join(c["name"] for c in bad))
        sys.exit(1)


asyncio.run(main())
