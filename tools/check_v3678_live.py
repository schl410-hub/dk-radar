#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.67.8 라이브 검증 — https://dk-signal.vercel.app

  LD_LIBRARY_PATH=/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu \
  PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers python3 tools/check_v3678_live.py

① 모바일 360×640 · 390×844 / PC 1280×800 · 1440×900 에서
   - 전적·기록 페이지 넘김(1→2→1, 목록 상단 스크롤, 다음 페이지 더 받기)
   - 카드 펼침(10명)·리플레이 바 보존
② 6개 탭(홈·캘린더·팬 응원·영상·전적·기록·게임) 가로 넘침·겹침·잘림 스캔
③ 스크린샷 downloads/dk-signal/v3678/ 에 저장
"""
import asyncio
import json
import pathlib
import re

from playwright.async_api import async_playwright

LIVE = "https://dk-signal.vercel.app"
OUT = pathlib.Path("/workspace/downloads/dk-signal/v3678")
LANGS = ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]
HANGUL = re.compile(r"[\uac00-\ud7a3]")
TABS = ["feed", "calendar", "cheer", "video", "solo", "game"]

passed = 0
failed = []
report = {}


def check(name, ok, detail=""):
    global passed
    if ok:
        passed += 1
        print("PASS " + name + ((" :: " + str(detail)[:180]) if detail else ""))
    else:
        failed.append(name)
        print("FAIL " + name + ((" :: " + str(detail)[:400]) if detail else ""))


DISMISS = """
() => {
  ['supPopClose', 'votePopClose', 'upPopClose'].forEach(function (id) {
    var b = document.getElementById(id);
    var box = b ? b.closest('.lg-modal') : null;
    if (b && box && !box.hidden) { try { b.click(); } catch (e) {} }
  });
  ['supPop', 'votePop', 'upPop', 'entryPop', 'igPop', 'rpSheet'].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) { el.hidden = true; el.classList.remove('is-open'); }
  });
  document.querySelectorAll('.lg-modal.is-open').forEach(function (el) { el.hidden = true; el.classList.remove('is-open'); });
  document.body.classList.remove('is-sheet');
}
"""

INIT = """
([lang, base]) => { try {
  localStorage.setItem('dk.signal.lang', lang);
  localStorage.setItem('dk.signal.base', base);
  const d = new Date();
  localStorage.setItem('dk.signal.votePop.hide', d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'));
  localStorage.setItem('dk.signal.update.hideUntil', '0');
} catch (e) {} }
"""


SCAN = """
() => {
  const vw = window.innerWidth;
  const vis = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  };
  const outside = [];
  document.querySelectorAll('body *').forEach((el) => {
    if (!vis(el)) return;
    const r = el.getBoundingClientRect();
    if (r.right > vw + 1.5 && el.scrollWidth <= el.clientWidth + 1) {
      // 가로 스크롤 컨테이너 안쪽은 정상(의도된 가로 스크롤)
      let p = el.parentElement, inScroller = false;
      while (p && p !== document.body) {
        const cs = getComputedStyle(p);
        if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && p.scrollWidth > p.clientWidth + 1) { inScroller = true; break; }
        p = p.parentElement;
      }
      if (!inScroller) outside.push({ cls: (el.className || '').toString().slice(0, 60), tag: el.tagName, right: Math.round(r.right) });
    }
  });
  const clipped = [];
  document.querySelectorAll('.card, .si-item, .chip, .pill, .vs-btn, .rt-card, .fcs-card').forEach((el) => {
    if (!vis(el)) return;
    if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflowX !== 'visible') {
      clipped.push({ cls: (el.className || '').toString().slice(0, 50), sw: el.scrollWidth, cw: el.clientWidth });
    }
  });
  return {
    vw,
    docScrollW: document.documentElement.scrollWidth,
    bodyScrollW: document.body.scrollWidth,
    outside: outside.slice(0, 8),
    clipped: clipped.slice(0, 8)
  };
}
"""


async def dismiss(page, rounds=5):
    for _ in range(rounds):
        try:
            await page.evaluate(DISMISS)
        except Exception:
            pass
        await page.wait_for_timeout(260)


async def open_app(page, tab, lang="ko", base="black"):
    await page.goto(LIVE + "/", wait_until="domcontentloaded")
    await page.evaluate(INIT, [lang, base])
    await page.goto(LIVE + "/?tab=" + tab, wait_until="load")
    await dismiss(page, 6)
    await page.wait_for_timeout(700)


async def solo_flow(page, tag, base_label):
    """전적·기록 탭 페이지 넘김 검증 + 캡처"""
    await page.wait_for_selector("#soloList .si-item", timeout=40000)
    try:
        await page.wait_for_function(
            "() => { const p = document.querySelector('#soloPager'); return p && p.getAttribute('aria-busy') === 'false'; }",
            timeout=40000)
    except Exception:
        pass
    await page.wait_for_timeout(1200)
    st = await page.evaluate("""() => ({
      items: document.querySelectorAll('#soloList .si-item').length,
      pagerHidden: document.querySelector('#soloPager') ? document.querySelector('#soloPager').hidden : null,
      status: (document.querySelector('#soloPager .si-pg-status') || {}).textContent || '',
      prevDisabled: (document.querySelector('#soloPager [data-si-page="prev"]') || {}).disabled,
      nextDisabled: (document.querySelector('#soloPager [data-si-page="next"]') || {}).disabled,
      bars: document.querySelectorAll('#soloList .si-replay-bar').length,
      openCards: document.querySelectorAll('#soloList .si-item.is-open').length,
      numsShown: (() => { const n = document.querySelector('#soloPager .si-pg-nums'); return n ? getComputedStyle(n).display !== 'none' : false; })(),
      overflowX: (() => { const p = document.querySelector('#soloPager'); return p ? p.scrollWidth - p.clientWidth : -1; })()
    })""")
    check(tag + " · 페이지 바 표시", st["pagerHidden"] is False, st)
    check(tag + " · 1페이지 10판", st["items"] == 10, st["items"])
    check(tag + " · 현재/전체 표시", re.match(r"^1 / \d+", st["status"] or "") is not None, st["status"])
    check(tag + " · 1페이지에서 이전 비활성", st["prevDisabled"] is True, st["prevDisabled"])
    check(tag + " · 페이지 바 가로 넘침 없음", st["overflowX"] <= 0, st["overflowX"])
    report[tag + ":page1"] = st

    await page.evaluate("() => document.querySelector('#soloPager').scrollIntoView({block:'center'})")
    await page.wait_for_timeout(500)
    await page.screenshot(path=str(OUT / (tag + "-pager.png")))
    if await page.locator("#soloPager").count():
        await page.locator("#soloPager").screenshot(path=str(OUT / (tag + "-pager-only.png")))

    # 카드 펼침(10명 상세) — 첫 카드는 기본으로 펼쳐져 있으니 아니면 누릅니다.
    await page.evaluate("() => document.querySelector('#soloList').scrollIntoView({block:'start'})")
    await page.wait_for_timeout(300)
    if await page.evaluate("() => document.querySelectorAll('#soloList .si-item.is-open').length") == 0:
        await page.click("#soloList .si-item .si-head")
        await page.wait_for_timeout(2200)
    else:
        await page.wait_for_timeout(600)
    ex = await page.evaluate("""() => ({
      open: document.querySelectorAll('#soloList .si-item.is-open').length,
      prows: document.querySelectorAll('#soloList .si-item.is-open .si-prow').length,
      bars: document.querySelectorAll('#soloList .si-replay-bar').length
    })""")
    check(tag + " · 카드 펼침 = 10명 상세", ex["open"] >= 1 and ex["prows"] >= 10, ex)
    check(tag + " · 리플레이 바 보존", ex["bars"] >= 1, ex["bars"])

    # 다음 페이지
    await page.evaluate("() => document.querySelector('#soloPager').scrollIntoView({block:'center'})")
    await page.wait_for_timeout(300)
    y0 = await page.evaluate("() => window.scrollY")
    await page.click('#soloPager [data-si-page="next"]')
    try:
        await page.wait_for_function(
            "() => { const p = document.querySelector('#soloPager'); return p && p.getAttribute('aria-busy') === 'true'; }",
            timeout=2000)
    except Exception:
        pass
    try:
        await page.wait_for_function(
            "() => { const p = document.querySelector('#soloPager'); return p && p.getAttribute('aria-busy') === 'false'; }",
            timeout=40000)
    except Exception:
        pass
    await page.wait_for_timeout(1400)
    p2 = await page.evaluate("""() => ({
      status: (document.querySelector('#soloPager .si-pg-status') || {}).textContent || '',
      items: document.querySelectorAll('#soloList .si-item').length,
      openCards: document.querySelectorAll('#soloList .si-item.is-open').length,
      listTop: Math.round(document.querySelector('#soloList').getBoundingClientRect().top),
      y: Math.round(window.scrollY),
      max: document.scrollingElement.scrollHeight - window.innerHeight
    })""")
    check(tag + " · 2페이지로 이동", (p2["status"] or "").startswith("2 /"), p2["status"])
    check(tag + " · 2페이지도 10판", p2["items"] == 10, p2["items"])
    check(tag + " · 페이지 전환 시 펼침 접힘", p2["openCards"] == 0, p2["openCards"])
    check(tag + " · 페이지 전환 시 목록 위로", (0 <= p2["listTop"] <= 130) or p2["y"] >= p2["max"] - 2,
          (y0, p2["y"], p2["listTop"], p2["max"]))
    report[tag + ":page2"] = p2
    await page.evaluate("() => document.querySelector('#soloPager').scrollIntoView({block:'center'})")
    await page.wait_for_timeout(400)
    await page.screenshot(path=str(OUT / (tag + "-p2.png")))

    # 이전 페이지 복귀
    await page.click('#soloPager [data-si-page="prev"]')
    await page.wait_for_timeout(1600)
    back = await page.evaluate("() => (document.querySelector('#soloPager .si-pg-status') || {}).textContent || ''")
    check(tag + " · 1페이지로 복귀", (back or "").startswith("1 /"), back)

    # 선수 전환 → 1페이지
    await page.click('#pillsSolo .pill:nth-child(3)')
    await page.wait_for_timeout(3000)
    for _ in range(3):
        await page.evaluate(DISMISS)
        await page.wait_for_timeout(200)
    sw = await page.evaluate("""() => ({
      status: (document.querySelector('#soloPager .si-pg-status') || {}).textContent || '',
      hidden: document.querySelector('#soloPager').hidden,
      items: document.querySelectorAll('#soloList .si-item').length
    })""")
    check(tag + " · 선수 전환 시 1페이지", (sw["status"] or "").startswith("1 /") or sw["hidden"], sw)
    await page.click('#pillsSolo .pill:nth-child(1)')
    await page.wait_for_timeout(2500)
    for _ in range(3):
        await page.evaluate(DISMISS)
        await page.wait_for_timeout(200)


async def scan(page, tag, tab):
    await page.evaluate("() => window.scrollTo(0, 0)")
    await page.wait_for_timeout(400)
    s = await page.evaluate(SCAN)
    ok = s["docScrollW"] <= s["vw"] + 1 and s["bodyScrollW"] <= s["vw"] + 1 and not s["outside"] and not s["clipped"]
    check("%s · %s 탭 레이아웃" % (tag, tab), ok, s)
    report["%s:%s:scan" % (tag, tab)] = s
    await page.screenshot(path=str(OUT / ("%s-%s-top.png" % (tag, tab))))
    # 아래로 스크롤한 화면도 한 장
    await page.evaluate("() => window.scrollTo(0, Math.min(document.body.scrollHeight - innerHeight, 900))")
    await page.wait_for_timeout(500)
    await page.screenshot(path=str(OUT / ("%s-%s-scroll.png" % (tag, tab))))
    s2 = await page.evaluate(SCAN)
    check("%s · %s 탭 스크롤 뒤 레이아웃" % (tag, tab),
          s2["docScrollW"] <= s2["vw"] + 1 and not s2["outside"], s2)


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        for w, h, tag, mobile in ((360, 640, "m360", True), (390, 844, "m390", True),
                                  (1280, 800, "pc1280", False), (1440, 900, "pc1440", False)):
            ctx = await browser.new_context(viewport={"width": w, "height": h},
                                            device_scale_factor=2 if mobile else 1,
                                            is_mobile=mobile, has_touch=mobile)
            page = await ctx.new_page()
            errs = []
            page.on("pageerror", lambda e: errs.append(str(e)))

            # 다크 · 전적 탭 전체 흐름
            await open_app(page, "solo", "ko", "black")
            await solo_flow(page, tag + "-dark", "black")

            # 라이트 테마 페이지 바
            await open_app(page, "solo", "ko", "white")
            await page.wait_for_selector("#soloList .si-item", timeout=40000)
            await page.wait_for_timeout(3000)
            await dismiss(page, 3)
            lt = await page.evaluate("""() => {
              const on = document.querySelector('#soloPager .si-pg-num.is-on');
              const g = (el, p) => el ? getComputedStyle(el)[p] : '';
              return { onColor: g(on, 'color'), onBg: g(on, 'backgroundColor'),
                       status: (document.querySelector('#soloPager .si-pg-status') || {}).textContent || '',
                       arrowColor: g(document.querySelector('#soloPager .si-pg-arrow'), 'color') };
            }""")
            check(tag + " · 라이트 테마 페이지 바", bool(lt["status"]), lt)
            await page.evaluate("() => document.querySelector('#soloPager').scrollIntoView({block:'center'})")
            await page.wait_for_timeout(500)
            await page.screenshot(path=str(OUT / (tag + "-light-pager.png")))
            if await page.locator("#soloPager").count():
                await page.locator("#soloPager").screenshot(path=str(OUT / (tag + "-light-pager-only.png")))

            # 6개 탭 레이아웃 스캔 (다크)
            for tab in TABS:
                await open_app(page, tab, "ko", "black")
                await page.wait_for_timeout(900)
                await dismiss(page, 3)
                await scan(page, tag, tab)

            # 영어(가장 긴 문구) 전적 탭
            await open_app(page, "solo", "en", "black")
            await page.wait_for_selector("#soloList .si-item", timeout=40000)
            await page.wait_for_timeout(2800)
            en = await page.evaluate("""() => {
              const pg = document.querySelector('#soloPager');
              const st = document.querySelector('#soloPager .si-pg-status');
              const nx = document.querySelector('#soloPager [data-si-page="next"]');
              return {
                nav: pg ? pg.getAttribute('aria-label') : '',
                statusAria: st ? st.getAttribute('aria-label') : '',
                next: nx ? nx.getAttribute('aria-label') : '',
                text: pg ? pg.innerText.replace(/\s+/g, ' ') : '',
                overflow: pg ? pg.scrollWidth - pg.clientWidth : -1
              };
            }""")
            check(tag + " · 영어 페이지 바(한글 없음·넘침 없음)",
                  not HANGUL.search((en["nav"] or "") + (en["statusAria"] or "") + (en["next"] or ""))
                  and en["overflow"] <= 0, en)

            check(tag + " · JS 오류 없음", not errs, errs[:3])
            await ctx.close()
        await browser.close()

    (OUT / "check-live.json").write_text(json.dumps({"passed": passed, "failed": failed, "report": report},
                                                    ensure_ascii=False, indent=2), encoding="utf-8")
    print("\n== %d passed, %d failed ==" % (passed, len(failed)))
    if failed:
        print("FAILED: " + ", ".join(failed))


if __name__ == "__main__":
    asyncio.run(main())
