"""v3.48.0 앱 로컬 확인 — 메시지북 '책에 담길 한마디' 자동 번역 · 동의 문구 제거.

  python3 tools/check_v348_book.py   (dev 서버가 떠 있으면 그대로 사용)
"""
import asyncio, json, os, sys, urllib.request

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromium-deps/root/usr/lib/x86_64-linux-gnu")
from playwright.async_api import async_playwright

API = "http://127.0.0.1:8765"
OUT = "/workspace/downloads/dk-signal"
PASS, FAIL = [], []


def ck(name, ok, detail=""):
    (PASS if ok else FAIL).append(name)
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(detail)) if detail else ""))


def post(path, body, headers=None):
    req = urllib.request.Request(API + path, data=json.dumps(body).encode(),
                                 headers=dict({"Content-Type": "application/json"}, **(headers or {})), method="POST")
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.loads(r.read().decode())


async def main():
    post("/__seed", {"items": [
        dict(player="doran", nick="Minh", lang="vi", date="2026-12-06", time="10:00:00", chip=2, consent=True,
             bookType="general", text="Cảm ơn bạn vì đã luôn cố gắng mỗi ngày, mình mong bạn luôn khỏe mạnh!"),
        dict(player="doran", nick="도토리단", lang="ko", date="2026-12-06", time="11:00:00", chip=1, consent=True,
             bookType="general", text="2027년에도 도란 선수 응원합니다!"),
    ]})
    async with async_playwright() as pw:
        br = await pw.chromium.launch()
        ctx = await br.new_context(viewport={"width": 390, "height": 900}, is_mobile=True, has_touch=True, locale="ko-KR")
        today = "2026-12-07"
        await ctx.add_init_script(
            "localStorage.setItem('dk.signal.supPop.hide','%s');"
            "localStorage.setItem('dk.signal.votePop.hide','%s');" % (today, today))
        pg = await ctx.new_page()
        errors = []
        pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errors.append(str(e)))
        await pg.goto(API + "/index.html", wait_until="load")
        await pg.wait_for_timeout(2500)
        await pg.click('[data-tab="cheer"]')
        await pg.wait_for_timeout(600)
        await pg.click('[data-fc-view="book"]')
        await pg.wait_for_timeout(2500)
        ck("book list rendered", await pg.locator("#bkList .bk-item").count() >= 2, await pg.locator("#bkList .bk-item").count())
        tr = await pg.locator("#bkList .bk-item .tr-box.bk-tr").count()
        ck("foreign entry auto translation box", tr >= 1, tr)
        trtxt = await pg.locator("#bkList .bk-item .tr-box.bk-tr .tr-t").first.inner_text() if tr else ""
        ck("translation text filled", len(trtxt.strip()) > 5, trtxt[:60])
        sub = await pg.locator('small[data-i18n="bk.entriesSub"]').inner_text()
        ck("caption new wording", sub.strip() == "공개로 남긴 응원이 담겨요", sub)
        foot = await pg.locator('footer p[data-i18n="bk.foot"]').inner_text()
        ck("foot new wording", "공개된 응원이 담겨요" in foot and "동의" not in foot, foot)
        ck("no consent wording in book", "동의" not in (await pg.inner_text("#bkEntrySec")))
        ck("no console errors", len(errors) == 0, errors[:3])
        await pg.screenshot(path=os.path.join(OUT, "v348-book-translation.png"), full_page=True)
        await br.close()
    print("%d passed, %d failed" % (len(PASS), len(FAIL)))
    if FAIL:
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
