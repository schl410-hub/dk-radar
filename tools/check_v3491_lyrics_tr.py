"""v3.49.1 앱 로컬 확인 — 가사 팝업 번역(🌐 번역 함께 보기 · 원문 줄 아래 번역 줄 · 같은 언어 안내).

  (dev 서버를 먼저 띄웁니다: DK_ALLOW_MEMORY_STORE=1 DK_SEED=1 DK_E2E_TRANSLATE=1 node tools/dev_server.js)
  python3 tools/check_v3491_lyrics_tr.py

- 번역 엔진은 DK_E2E_TRANSLATE=1 스텁('E2E ko' 접두어)으로 고정해 바깥 API 상태와 무관하게 확인합니다.
- 가사는 실제 LRCLIB 에서 받아 옵니다(킹누 雨燦々 · 잔나비 — 두 곡 모두 LRCLIB 에 있음).
"""
import asyncio, json, os, sys, urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

API = os.environ.get("DK_API", "http://127.0.0.1:8765")
OUT = "/workspace/downloads/dk-signal"
PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)) if detail else ""))


def post(path, body):
    req = urllib.request.Request(API + path, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.loads(r.read().decode())


async def open_lyrics(pg, title_part):
    """플레이리스트에서 그 곡의 가사 팝업을 엽니다."""
    rows = pg.locator("#plList .pl-row")
    n = await rows.count()
    for i in range(n):
        txt = await rows.nth(i).inner_text()
        if title_part in txt:
            await rows.nth(i).locator("[data-pl-lyr]").click()
            return True
    if n:
        await rows.nth(0).locator("[data-pl-lyr]").click()
        return False
    return None


async def main():
    post("/__seed", {"items": [
        dict(player="doran", nick="노래팬", lang="ko", date="2026-12-06", time="10:00:00", kind="song",
             song={"artist": "잔나비", "title": "주저하는 연인들을 위해", "reason": "새벽 솔랭에 어울려요"},
             text="잔나비 - 주저하는 연인들을 위해 · 새벽 솔랭에 어울려요"),
        dict(player="doran", nick="티밀리", lang="tw", date="2026-12-06", time="12:00:00", kind="song",
             song={"artist": "King Gnu", "title": "雨燦々", "reason": ""},
             text="King Gnu-雨燦々"),
    ]})
    async with async_playwright() as pw:
        br = await pw.chromium.launch()
        ctx = await br.new_context(viewport={"width": 390, "height": 900}, is_mobile=True,
                                   has_touch=True, locale="ko-KR")
        today = "2026-12-07"
        await ctx.add_init_script(
            "localStorage.setItem('dk.signal.supPop.hide','%s');"
            "localStorage.setItem('dk.signal.votePop.hide','%s');" % (today, today))
        pg = await ctx.new_page()
        errs = []
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(API + "/index.html", wait_until="load")
        await pg.wait_for_timeout(2200)
        await pg.click('[data-tab="cheer"]')
        await pg.wait_for_timeout(500)
        await pg.click('[data-fc-view="playlist"]')
        await pg.wait_for_timeout(2600)
        ck("playlist rows", await pg.locator("#plList .pl-row").count() >= 2)

        # ---------- ① 일본어 가사 → 한국어 번역 ----------
        found = await open_lyrics(pg, "雨燦々")
        ck("opened King Gnu lyrics", found is True, found)
        await pg.wait_for_timeout(500)
        ck("lyrics modal opens", await pg.is_visible("#plModal"))
        await pg.wait_for_timeout(4200)
        body = await pg.inner_text("#plmBody")
        ck("lyrics text filled", len(body.strip()) > 20, body[:40].replace("\n", " "))
        ck("tr bar visible", await pg.is_visible("#plmTrBar"))
        ck("tr button default label", "번역 함께 보기" in await pg.inner_text("#plmTrBtn"))
        ck("no translated lines before tapping", await pg.locator("#plmBody .plm-tline").count() == 0)

        await pg.click("#plmTrBtn")
        await pg.wait_for_timeout(3500)
        tl = await pg.locator("#plmBody .plm-tline").count()
        ck("translated lines appear", tl > 5, tl)
        first = await pg.locator("#plmBody .plm-tline").first.inner_text()
        ck("translated line is target language", "[E2E ko]" in first, first)
        ck("toggle flips to 원문만 보기", "원문만 보기" in await pg.inner_text("#plmTrBtn"))
        ck("info shows original language", "원문" in await pg.inner_text("#plmTrInfo"), await pg.inner_text("#plmTrInfo"))
        ck("source note marks machine translation", "자동 번역" in await pg.inner_text("#plmSrc"), await pg.inner_text("#plmSrc"))
        ck("original lines still there", await pg.locator("#plmBody .plm-line").count() > 5,
           await pg.locator("#plmBody .plm-line").count())
        await pg.screenshot(path=os.path.join(OUT, "v3491-lyrics-tr-local.png"))
        o = await pg.evaluate("() => ({sw: document.documentElement.scrollWidth, iw: window.innerWidth})")
        ck("no horizontal overflow (tr on)", o["sw"] <= o["iw"] + 1, o)

        await pg.click("#plmTrBtn")
        await pg.wait_for_timeout(500)
        ck("toggling off hides translation", await pg.locator("#plmBody .plm-tline").count() == 0)
        ck("toggle back to 번역 함께 보기", "번역 함께 보기" in await pg.inner_text("#plmTrBtn"))
        await pg.click("#plmTrBtn")
        await pg.wait_for_timeout(700)
        ck("second tap reuses session cache (no reload)", await pg.locator("#plmBody .plm-tline").count() > 5)
        await pg.click("#plmClose")
        await pg.wait_for_timeout(300)

        # ---------- ② 한국어 가사 → 번역 버튼은 안내만(요청 없음) ----------
        await open_lyrics(pg, "잔나비")
        await pg.wait_for_timeout(500)
        await pg.wait_for_timeout(3800)
        kbody = await pg.inner_text("#plmBody")
        ck("korean lyrics loaded", len(kbody.strip()) > 20, kbody[:30].replace("\n", " "))
        await pg.click("#plmTrBtn")
        await pg.wait_for_timeout(1200)
        ck("same language note", "이미 화면 언어" in await pg.inner_text("#plmTrInfo"), await pg.inner_text("#plmTrInfo"))
        ck("same language adds no translation", await pg.locator("#plmBody .plm-tline").count() == 0)
        await pg.screenshot(path=os.path.join(OUT, "v3491-lyrics-same-lang.png"))
        await pg.click("#plmClose")

        ck("no console errors", len(errs) == 0, errs[:3])
        await br.close()
    print("%d passed, %d failed" % (len(PASS), len(FAIL)))
    if FAIL:
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
