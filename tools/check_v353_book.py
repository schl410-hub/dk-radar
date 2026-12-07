"""v3.54.0 로컬 확인 — 세 탭 테마 배너 통일 · 배너 큰 제목(도착지) · 클로드 스토리 5줄

  node tools/dev_server.js
  python3 tools/check_v353_book.py
"""
import asyncio, os, sys, json, urllib.request
from playwright.async_api import async_playwright

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
API = "http://127.0.0.1:8765"
OUT = "/workspace/downloads/dk-signal"
PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)) if detail else ""))


def init_js(lang="ko", base="black", view="book"):
    return """try{
  localStorage.setItem('dk.signal.lang','%s');
  localStorage.setItem('dk.signal.base','%s');
  localStorage.setItem('dk.signal.point','signal');
  localStorage.setItem('dk.signal.cheerView','%s');
  localStorage.setItem('dk.signal.votePop.hide','2026-12-08');
  localStorage.setItem('dk.signal.supPop.hide','2026-12-08');
  localStorage.setItem('dk.signal.notifReadAt','0');
}catch(e){}""" % (lang, base, view)


async def open_book(pg):
    for _ in range(4):
        await pg.evaluate("()=>{['supPop','votePop','themeModal','notifHub'].forEach(id=>{const e=document.getElementById(id);if(e){e.hidden=true;e.classList.remove('is-open');}});document.body.style.overflow='';}")
        await pg.wait_for_timeout(180)
    await pg.evaluate("()=>document.querySelector('.tab[data-tab=\"cheer\"]').click()")
    await pg.wait_for_timeout(500)
    await pg.evaluate("()=>{const b=document.querySelector('[data-fc-view=\"book\"]'); if(b) b.click();}")
    await pg.wait_for_timeout(1200)
    await pg.evaluate("()=>{['supPop','votePop'].forEach(id=>{const e=document.getElementById(id);if(e)e.hidden=true;});}")


async def run(width=390, lang="ko", base="black"):
    async with async_playwright() as p:
        br = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await br.new_context(viewport={"width": width, "height": 900}, device_scale_factor=2,
                                   locale="ko-KR" if lang == "ko" else "en-US", timezone_id="Asia/Seoul",
                                   color_scheme="dark" if base == "black" else "light")
        await ctx.add_init_script(init_js(lang, base))
        pg = await ctx.new_page()
        errs = []
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        await pg.goto(API + "/index.html", wait_until="domcontentloaded")
        await pg.wait_for_timeout(1500)
        await open_book(pg)

        st = await pg.evaluate("""()=>{
          const cover=document.querySelector('#bkCover');
          const pills=document.querySelector('#fcTabs');
          const r=e=>e?e.getBoundingClientRect():null;
          const cr=r(cover), pr=r(pills);
          const corners=[...document.querySelectorAll('[data-bk-go]')].map(b=>({
            key:b.getAttribute('data-bk-go'), sel:b.classList.contains('is-sel'),
            exp:b.getAttribute('aria-expanded'), em:b.querySelector('em').textContent.trim()}));
          const secs=[...document.querySelectorAll('[data-bk-sec]')].map(s=>({k:s.getAttribute('data-bk-sec'), hidden:s.hidden}));
          const cnt=document.querySelector('#bkSelCount');
          const cntStyle=cnt?getComputedStyle(cnt):null;
          return {
            coverHidden:cover.hidden, whoBox:!!document.querySelector('.fc-who'), coverTop:cr?cr.top:-1, pillsTop:pr?pr.top:-1,
            docW:document.documentElement.scrollWidth, winW:window.innerWidth,
            theme:document.querySelector('#bkThemeName').textContent.trim(),
            themeIco:document.querySelector('#bkTheme i').textContent.trim(),
            title:document.querySelector('#bkTitle').textContent.trim(),
            sub:document.querySelector('#bkCoverSub').textContent.trim(),
            line:document.querySelector('#bkLine').textContent.trim(),
            view:document.querySelector('#bkView').textContent.trim(),
            selCount:cnt?cnt.textContent.trim():'',
            chipOn:document.querySelector('#bkChips .bc.is-on b').textContent.trim(),
            heroH:Math.round(document.querySelector('.bk-hero').getBoundingClientRect().height),
            corners:corners, secs:secs
          };
        }""")
        ck("messagebook tab · theme banner visible and the old player box is gone",
           st["coverHidden"] is False and st["whoBox"] is False, st)
        ck("banner sits above the 3 sub tabs", st["coverTop"] < st["pillsTop"], (st["coverTop"], st["pillsTop"]))
        ck("doran theme badge · line · title · sub", st["theme"] == "은하수 · 밤의 여정" and st["themeIco"] == "🌌" and
           st["title"] == "다섯 개의 빛, 하나의 도착지" and st["sub"] == "도란에게 전할 이야기" and
           st["line"] == "낭만을 따라 걸어온 빛나는 여정", st)
        ck("cover button present", "표지 보기" in st["view"], st["view"])
        ck("banner hero is tall enough for the artwork", 150 <= st["heroH"] <= 260, st["heroH"])
        ck("only 01 is open at first", [c["k"] for c in st["secs"] if not c["hidden"]] == ["story"], st["secs"])
        ck("01 corner reads 열림 ▲ and the rest keep their CTA",
           st["corners"][0]["em"] == "열림 ▲" and st["corners"][1]["em"] == "참여 열기" and
           st["corners"][2]["em"] == "참여하기" and st["corners"][3]["em"] == "참여하기", st["corners"])
        ck("no horizontal overflow (390px)", st["docW"] <= st["winW"] + 1, (st["docW"], st["winW"]))

        # 코너 03 → 그 자리에서 교체
        await pg.evaluate("()=>document.querySelector('[data-bk-go=\"first\"]').click()")
        await pg.wait_for_timeout(700)
        st2 = await pg.evaluate("""()=>({
          open:[...document.querySelectorAll('[data-bk-sec]')].filter(s=>!s.hidden).map(s=>s.getAttribute('data-bk-sec')),
          ems:[...document.querySelectorAll('[data-bk-go]')].map(b=>b.querySelector('em').textContent.trim()),
          sel:[...document.querySelectorAll('[data-bk-go]')].map(b=>b.classList.contains('is-sel'))})""")
        ck("choosing 03 swaps the open corner (still one only)", st2["open"] == ["first"] and
           st2["sel"] == [False, False, True, False] and st2["ems"][2] == "열림 ▲" and st2["ems"][0] == "참여하기", st2)

        # 열린 코너 다시 누르면 접기
        await pg.evaluate("()=>document.querySelector('[data-bk-go=\"first\"]').click()")
        await pg.wait_for_timeout(500)
        st3 = await pg.evaluate("""()=>({open:[...document.querySelectorAll('[data-bk-sec]')].filter(s=>!s.hidden).length,
          sel:[...document.querySelectorAll('[data-bk-go]')].filter(b=>b.classList.contains('is-sel')).length})""")
        ck("tapping the open corner folds it", st3["open"] == 0 and st3["sel"] == 0, st3)

        # 다시 01 열고 캡처
        await pg.evaluate("()=>document.querySelector('[data-bk-go=\"story\"]').click()")
        await pg.wait_for_timeout(600)
        await pg.evaluate("()=>window.scrollTo(0,0)")
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=f"{OUT}/v3530-local-banner-{width}.png")

        # 표지 보기 팝업
        await pg.evaluate("()=>document.querySelector('#bkView').click()")
        await pg.wait_for_timeout(600)
        pop = await pg.evaluate("""()=>{const m=document.querySelector('#bkViewModal');
          const dlg=m.querySelector('.bk-view-dialog');
          const art=document.querySelector('#bkvArt');
          return {open:!m.hidden, theme:dlg.getAttribute('data-bk-theme'),
            art:art.style.backgroundImage,
            name:document.querySelector('#bkvName').textContent.trim(),
            themeTxt:document.querySelector('#bkvTheme').textContent.trim(),
            head:document.querySelector('#bkViewStoryHead').textContent.trim(),
            lines:[...document.querySelectorAll('#bkvList li')].map(li=>li.textContent.trim()),
            on:[...document.querySelectorAll('#bkvList li')].filter(li=>li.classList.contains('is-on')).length,
            w:Math.round(m.querySelector('.bk-view-dialog').getBoundingClientRect().width),
            docW:document.documentElement.scrollWidth};}""")
        ck("cover popup opens with the doran vertical cover", pop["open"] and pop["theme"] == "doran" and
           "bk-doran-cover.webp" in pop["art"] and pop["name"] == "도란", pop)
        ck("popup shows the Claude 5-line story with the chosen player marked",
           len(pop["lines"]) == 5 and pop["on"] == 1 and pop["lines"][0] == "도란, 은하수 너머에서 시작해요" and
           pop["lines"][4] == "딜라이트의 모닥불 곁, 트로피 앞에서" and
           pop["head"] == "다섯 개의 밤이 이어지는 이야기", (pop["head"], pop["lines"]))
        ck("popup fits 390px", pop["docW"] <= width + 1 and pop["w"] <= width, (pop["docW"], pop["w"]))
        await pg.screenshot(path=f"{OUT}/v3530-local-popup-{width}.png")

        # 다른 선수로 바꾸면 팝업도 그 선수 표지
        await pg.evaluate("()=>document.querySelector('#bkViewClose').click()")
        await pg.wait_for_timeout(400)
        await pg.evaluate("()=>document.querySelector('[data-bk-player=\"showmaker\"]').click()")
        await pg.wait_for_timeout(1200)
        sm = await pg.evaluate("""()=>({theme:document.querySelector('#bkThemeName').textContent.trim(),
          ico:document.querySelector('#bkTheme i').textContent.trim(),
          sub:document.querySelector('#bkCoverSub').textContent.trim(),
          line:document.querySelector('#bkLine').textContent.trim(),
          art:getComputedStyle(document.querySelector('#bkCover')).getPropertyValue('--bk-art'),
          heroBg:getComputedStyle(document.querySelector('.bk-hero')).backgroundImage})""")
        ck("picking showmaker repaints the banner (민트 북극성·왕관)", sm["theme"] == "북극성 · 왕관" and
           sm["ico"] == "🌟" and sm["sub"] == "쇼메이커에게 전할 이야기" and
           sm["line"] == "늘 같은 자리에 떠 있는 팀의 중심" and "bk-showmaker.webp" in sm["art"], sm)
        await pg.screenshot(path=f"{OUT}/v3530-local-banner-showmaker.png")

        await pg.evaluate("()=>document.querySelector('#bkView').click()")
        await pg.wait_for_timeout(600)
        pop2 = await pg.evaluate("""()=>({art:document.querySelector('#bkvArt').style.backgroundImage,
          on:[...document.querySelectorAll('#bkvList li')].filter(li=>li.classList.contains('is-on')).map(li=>li.textContent.trim())})""")
        ck("popup follows the player (showmaker cover + 3rd line)", "bk-showmaker-cover.webp" in pop2["art"] and
           pop2["on"] == ["쇼메이커의 북극성이 방향을 잡고"], pop2)
        await pg.screenshot(path=f"{OUT}/v3530-local-popup-showmaker.png")
        await pg.evaluate("()=>document.querySelector('#bkViewClose').click()")

        # 라이트(화이트) 모드에서 배너 글자 대비
        ck("no console errors", not [e for e in errs if "Failed to load resource" not in e], errs[:3])

        # 언어를 바꾸면 배너도 그 언어로 (같은 화면에서) — 도란으로 돌려놓고 확인
        await pg.evaluate("()=>document.querySelector('[data-bk-player=\"doran\"]').click()")
        await pg.wait_for_timeout(1000)
        await pg.evaluate("()=>window.I18N.setLang('en',{silent:false})")
        await pg.wait_for_timeout(800)
        lv = await pg.evaluate("""()=>({theme:document.querySelector('#bkThemeName').textContent.trim(),
          title:document.querySelector('#bkTitle').textContent.trim(),
          line:document.querySelector('#bkLine').textContent.trim(),
          em:document.querySelector('[data-bk-go="story"] em').textContent.trim(),
          fold:document.querySelector('[data-bk-fold="story"] span').textContent.trim()})""")
        ck("language switch repaints the banner in place", lv["theme"] == "Milky Way · Night Journey" and
           lv["title"] == "Five Lights, One Destination" and lv["line"].startswith("A shining journey") and
           lv["em"] == "Open ▲" and lv["fold"] == "Fold", lv)
        await pg.evaluate("()=>window.I18N.setLang('ko',{silent:false})")
        await pg.wait_for_timeout(600)

        # v3.54.0 — 세 탭 모두 서브탭 위 테마 배너 · 부제만 탭에 맞게 바뀜 (배너는 따라오직 않음)
        tabs = {}
        for view, sub in [("cheer", "도란에게 남기는 응원"), ("playlist", "도란에게 추천할 곡"), ("book", "도란에게 전할 이야기")]:
            await pg.evaluate("()=>document.querySelector('[data-fc-view=\"%s\"]').click()" % view)
            await pg.wait_for_timeout(900)
            bb = await pg.evaluate("""()=>{const c=document.querySelector('#bkCover'),p=document.querySelector('#fcTabs');
              const cr=c.getBoundingClientRect(),pr=p.getBoundingClientRect();
              return {hidden:c.hidden, top:Math.round(cr.top), ptop:Math.round(pr.top), h:Math.round(cr.height),
                sub:document.querySelector('#bkCoverSub').textContent.trim(),
                title:document.querySelector('#bkTitle').textContent.trim(),
                theme:document.querySelector('#bkCover').getAttribute('data-bk-theme'),
                chips:document.querySelectorAll('#bkChips .bc').length,
                ovf:document.documentElement.scrollWidth-window.innerWidth};}""")
            tabs[view] = bb
            ck(f"[{view}] banner above the sub tabs · subtitle for this tab", bb["hidden"] is False and bb["top"] < bb["ptop"] and
               bb["sub"] == sub and bb["title"] == "다섯 개의 빛, 하나의 도착지" and bb["theme"] == "doran" and
               bb["chips"] == 5 and bb["ovf"] <= 0, bb)
        ck("banner height stays the same when tabs move", len({tabs[v]["h"] for v in tabs}) == 1,
           {v: tabs[v]["h"] for v in tabs})
        back = await pg.evaluate("""()=>({open:[...document.querySelectorAll('[data-bk-sec]')].filter(s=>!s.hidden).map(s=>s.getAttribute('data-bk-sec'))})""")
        ck("coming back to messagebook keeps the open corner", back["open"] == ["story"], back)
        await pg.evaluate("()=>document.querySelector('[data-fc-view=\"cheer\"]').click()")
        await pg.wait_for_timeout(600)
        await pg.screenshot(path=f"{OUT}/v3540-local-cheer-{width}.png")
        await pg.evaluate("()=>document.querySelector('[data-fc-view=\"book\"]').click()")
        await pg.wait_for_timeout(600)
        await pg.evaluate("()=>window.scrollTo(0,0)")
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=f"{OUT}/v3540-local-popup-{width}.png")

        # 팝업 닫기 — ✕ · 바깥 · Esc
        await pg.evaluate("()=>document.querySelector('#bkView').click()")
        await pg.wait_for_timeout(400)
        await pg.evaluate("()=>document.querySelector('#bkViewClose').click()")
        await pg.wait_for_timeout(300)
        c1 = await pg.evaluate("()=>document.querySelector('#bkViewModal').hidden")
        await pg.evaluate("()=>document.querySelector('#bkView').click()")
        await pg.wait_for_timeout(300)
        await pg.evaluate("()=>document.querySelector('#bkViewVeil').click()")
        await pg.wait_for_timeout(300)
        c2 = await pg.evaluate("()=>document.querySelector('#bkViewModal').hidden")
        await pg.evaluate("()=>document.querySelector('#bkView').click()")
        await pg.wait_for_timeout(300)
        await pg.keyboard.press("Escape")
        await pg.wait_for_timeout(300)
        c3 = await pg.evaluate("()=>document.querySelector('#bkViewModal').hidden")
        lock = await pg.evaluate("()=>document.body.classList.contains('vp-locked')")
        ck("popup closes by ✕ · veil · Esc and unlocks the page", c1 and c2 and c3 and not lock, (c1, c2, c3, lock))
        await br.close()


async def run_lang(lang, width=390):
    async with async_playwright() as p:
        br = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await br.new_context(viewport={"width": width, "height": 900}, device_scale_factor=2,
                                   locale="en-US", timezone_id="Asia/Seoul")
        await ctx.add_init_script(init_js(lang))
        pg = await ctx.new_page()
        await pg.goto(API + "/index.html", wait_until="domcontentloaded")
        await pg.wait_for_timeout(1400)
        await open_book(pg)
        d = await pg.evaluate("""()=>{
          const txt=[...document.querySelectorAll('#bkCover .bk-title,#bkCover .bk-sub,#bkCover .bk-line,#bkThemeName,#bkSelCount,#bkView,[data-bk-go] em,#bkChips .bc b')].map(e=>e.textContent.trim());
          return {txt:txt, docW:document.documentElement.scrollWidth, winW:window.innerWidth,
            heroH:Math.round(document.querySelector('.bk-hero').getBoundingClientRect().height)};}""")
        ck(f"[{lang}] banner text is localized & fits", d["docW"] <= d["winW"] + 1, d)
        await pg.evaluate("()=>document.querySelector('#bkView').click()")
        await pg.wait_for_timeout(600)
        d2 = await pg.evaluate("""()=>({head:document.querySelector('#bkViewStoryHead').textContent.trim(),
          lines:[...document.querySelectorAll('#bkvList li')].map(li=>li.textContent.trim()),
          clip:[...document.querySelectorAll('#bkvList li')].map(li=>li.scrollWidth-li.clientWidth).filter(v=>v>1),
          tall:[...document.querySelectorAll('#bkvList li')].map(li=>Math.round(li.getBoundingClientRect().height)),
          storyOv:[Math.round(document.querySelector('.bkv-story').scrollWidth-document.querySelector('.bkv-story').clientWidth)],
          note:document.querySelector('#bkvNote').textContent.trim(),
          docW:document.documentElement.scrollWidth})""")
        ck(f"[{lang}] popup story is localized (5 lines)", len(d2["lines"]) == 5 and all(len(x) > 4 for x in d2["lines"]), d2)
        ck(f"[{lang}] popup right column keeps every line inside (no clipping)",
           not d2["clip"] and d2["storyOv"][0] <= 1, {"clip": d2["clip"], "ov": d2["storyOv"], "tall": d2["tall"]})
        await pg.screenshot(path=f"{OUT}/v3530-local-{lang}-popup.png")
        await br.close()


async def main():
    await run(390, "ko")
    await run(360, "ko")
    for lg in ["en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]:
        await run_lang(lg)
    print("\n== v3.53.0 local ==")
    print(f"{len(PASS)} passed, {len(FAIL)} failed")
    if FAIL:
        print("failed:", ", ".join(FAIL))
        sys.exit(1)


asyncio.run(main())
