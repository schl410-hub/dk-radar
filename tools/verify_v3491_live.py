"""v3.49.1 라이브 확인 — 실제 dk-signal.vercel.app 플레이리스트 가사 팝업 + 🌐 번역(한국어).

  python3 tools/verify_v3491_live.py

- 모바일 390 · PC 1280 에서 King Gnu - 雨燦々 가사 팝업을 열고 '번역 함께 보기'를 눌러
  원문 줄 아래 번역 줄이 실제로 채워지는지 확인합니다(실제 MyMemory 번역 · 서버 저장 없음).
- 캡처: downloads/dk-signal/v3491-lyrics-ko-tr.png (모바일) · live-v3491-lyrics-pc.png (PC)
"""
import asyncio, os, sys

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

APP = "https://dk-signal.vercel.app"
OUT = "/workspace/downloads/dk-signal"
PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)) if detail else ""))


async def open_lyrics(pg):
    await pg.goto(APP + "/index.html", wait_until="load")
    await pg.wait_for_timeout(2600)
    await pg.click('[data-tab="cheer"]')
    await pg.wait_for_timeout(600)
    await pg.click('[data-fc-view="playlist"]')
    await pg.wait_for_timeout(3200)
    rows = pg.locator("#plList .pl-row")
    n = await rows.count()
    if not n:
        return False
    for i in range(n):
        if "雨燦々" in (await rows.nth(i).inner_text()):
            await rows.nth(i).locator("[data-pl-lyr]").click()
            return True
    await rows.nth(0).locator("[data-pl-lyr]").click()
    return False


async def main():
    async with async_playwright() as pw:
        br = await pw.chromium.launch()
        hide = ("localStorage.setItem('dk.signal.supPop.hide','2026-12-07');"
                "localStorage.setItem('dk.signal.votePop.hide','2026-12-07');")

        # ---------- 모바일 ----------
        ctx = await br.new_context(viewport={"width": 390, "height": 900}, is_mobile=True,
                                   has_touch=True, locale="ko-KR")
        await ctx.add_init_script(hide)
        pg = await ctx.new_page()
        errs = []
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs.append(str(e)))
        ck("live: King Gnu row found", await open_lyrics(pg) is True)
        await pg.wait_for_timeout(600)
        ck("live: lyrics modal", await pg.is_visible("#plModal"))
        await pg.wait_for_timeout(4500)
        body = await pg.inner_text("#plmBody")
        ck("live: lyrics filled", len(body.strip()) > 20, body[:30].replace("\n", " "))
        ck("live: tr bar visible", await pg.is_visible("#plmTrBar"))
        ck("live: default label", "번역 함께 보기" in await pg.inner_text("#plmTrBtn"))
        await pg.click("#plmTrBtn")
        await pg.wait_for_timeout(1500)
        busy = await pg.inner_text("#plmTrBtn")
        ck("live: shows translating state", ("번역 중" in busy) or ("원문만 보기" in busy), busy.replace("\n", " "))
        await pg.wait_for_timeout(12000)
        tl = await pg.locator("#plmBody .plm-tline").count()
        ck("live: translated lines appear (ko)", tl > 5, tl)
        first = await pg.locator("#plmBody .plm-tline").first.inner_text() if tl else ""
        ck("live: translation is Korean", any("\uac00" <= ch <= "\ud7a3" for ch in first), first)
        info = await pg.inner_text("#plmTrInfo")
        ck("live: original language shown", "원문" in info, info)
        ck("live: machine translation note", "자동 번역" in await pg.inner_text("#plmSrc"))
        await pg.screenshot(path=os.path.join(OUT, "v3491-lyrics-ko-tr.png"))
        o = await pg.evaluate("() => ({sw: document.documentElement.scrollWidth, iw: window.innerWidth})")
        ck("live: no horizontal overflow", o["sw"] <= o["iw"] + 1, o)
        await pg.click("#plmTrBtn")
        await pg.wait_for_timeout(600)
        ck("live: toggle off hides translation", await pg.locator("#plmBody .plm-tline").count() == 0)
        ck("live: no console errors", len(errs) == 0, errs[:3])
        await ctx.close()

        # ---------- PC ----------
        ctx2 = await br.new_context(viewport={"width": 1280, "height": 960}, locale="ko-KR")
        await ctx2.add_init_script(hide)
        pg2 = await ctx2.new_page()
        errs2 = []
        pg2.on("pageerror", lambda e: errs2.append(str(e)))
        ck("live PC: King Gnu row found", await open_lyrics(pg2) is True)
        await pg2.wait_for_timeout(4500)
        await pg2.click("#plmTrBtn")
        await pg2.wait_for_timeout(12000)
        ck("live PC: translated lines", await pg2.locator("#plmBody .plm-tline").count() > 5,
           await pg2.locator("#plmBody .plm-tline").count())
        await pg2.screenshot(path=os.path.join(OUT, "live-v3491-lyrics-pc.png"))
        ck("live PC: no page errors", len(errs2) == 0, errs2[:2])
        await br.close()

    print("%d passed, %d failed" % (len(PASS), len(FAIL)))
    if FAIL:
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
