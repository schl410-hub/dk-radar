"""v3.49.0 앱 로컬 확인 — 플레이리스트 유튜브 팝업 · 가사 팝업 · 앨범 표지·30초 미리듣기.

  (dev 서버를 먼저 띄웁니다: DK_ALLOW_MEMORY_STORE=1 DK_SEED=1 node tools/dev_server.js)
  python3 tools/check_v349_playlist.py
"""
import asyncio, json, os, sys, urllib.request, socket, subprocess, time

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

API = "http://127.0.0.1:8765"
OUT = "/workspace/downloads/dk-signal"
PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)) if detail else ""))


def port_open(port):
    s = socket.socket(); s.settimeout(0.4)
    try:
        s.connect(("127.0.0.1", port)); return True
    except Exception:
        return False
    finally:
        s.close()


def post(path, body):
    req = urllib.request.Request(API + path, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.loads(r.read().decode())


async def main():
    post("/__seed", {"items": [
        dict(player="doran", nick="노래팬", lang="ko", date="2026-12-06", time="10:00:00", kind="song",
             song={"artist": "NMIXX", "title": "Blue Valentine", "reason": "도란 잭스 하이라이트에 이 곡"},
             text="NMIXX - Blue Valentine · 도란 잭스 하이라이트에 이 곡"),
        dict(player="doran", nick="티밀리", lang="ko", date="2026-12-06", time="11:00:00", kind="song",
             song={"artist": "잔나비", "title": "주저하는 연인들을 위해", "reason": "새벽 솔랭에 어울려요"},
             text="잔나비 - 주저하는 연인들을 위해 · 새벽 솔랭에 어울려요"),
    ]})
    async with async_playwright() as pw:
        br = await pw.chromium.launch()
        ctx = await br.new_context(viewport={"width": 390, "height": 900}, is_mobile=True, has_touch=True, locale="ko-KR")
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
        rows = await pg.locator("#plList .pl-row").count()
        ck("playlist rows", rows >= 2, rows)
        await pg.wait_for_timeout(2500)
        art = await pg.evaluate("() => document.querySelectorAll('#plList .pl-th img').length")
        ck("album art loaded (iTunes)", art >= 1, art)

        # 유튜브 팝업
        await pg.locator("#plList [data-pl-yt]").first.click()
        await pg.wait_for_timeout(600)
        ck("yt modal opens", await pg.is_visible("#plModal"))
        await pg.wait_for_timeout(4500)
        src = await pg.evaluate("() => document.querySelector('#plmFrame').src")
        ck("yt iframe has embed src", "youtube.com/embed/" in src, src)
        ck("yt kind label", "유튜브" in await pg.inner_text("#plmKind"), await pg.inner_text("#plmKind"))
        await pg.screenshot(path=os.path.join(OUT, "v349-yt-popup.png"))
        await pg.click("#plmClose")
        await pg.wait_for_timeout(400)
        ck("yt modal closes", await pg.is_hidden("#plModal"))

        # 가사 팝업
        await pg.locator("#plList [data-pl-lyr]").first.click()
        await pg.wait_for_timeout(500)
        ck("lyrics modal opens", await pg.is_visible("#plModal"))
        await pg.wait_for_timeout(4500)
        body = await pg.inner_text("#plmBody")
        ck("lyrics text filled", len(body.strip()) > 20, body[:50].replace("\n", " "))
        ck("lyrics source note", "LRCLIB" in await pg.inner_text("#plmSrc"), await pg.inner_text("#plmSrc"))
        await pg.screenshot(path=os.path.join(OUT, "v349-lyrics-popup.png"))
        o = await pg.evaluate("() => ({sw: document.documentElement.scrollWidth, iw: window.innerWidth})")
        ck("no horizontal overflow", o["sw"] <= o["iw"] + 1, o)
        ck("no console errors", len(errs) == 0, errs[:3])
        await pg.click("#plmClose")
        await br.close()
    print("%d passed, %d failed" % (len(PASS), len(FAIL)))
    if FAIL:
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
